import {
  AuditProvider,
  AuthProvider,
  AuthorisationProvider,
  DirectoryProvider,
  MembershipProvider,
  Page,
  ProvisioningProvider,
  TeamRepository,
  TemplateRepository,
} from "../contracts";
import {
  AuditEvent,
  Membership,
  Team,
  Template,
  TemplateVersion,
  UserContext,
  UserIdentity,
} from "../../domain/models";
import { ApiError, requireUuid } from "../../domain/errors";
import { effectiveRole } from "../../domain/policy";
import { FixtureData } from "./fixtures";

/* global __BUILD_MODE__, location */

export function assertMockEnvironment(): void {
  if (__BUILD_MODE__ !== "development" && __BUILD_MODE__ !== "test") {
    throw new ApiError(
      503,
      "MOCKS_FORBIDDEN",
      "Development providers are forbidden in production."
    );
  }
  if (
    typeof location !== "undefined" &&
    !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  ) {
    throw new ApiError(
      503,
      "MOCKS_FORBIDDEN",
      "Development fixtures are restricted to loopback hosts."
    );
  }
}

export function snapshot<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

export class MockAuth implements AuthProvider {
  selectedPersona = "multi";
  constructor(private readonly data: FixtureData) {
    assertMockEnvironment();
  }
  selectPersona(id: string): void {
    assertMockEnvironment();
    if (!this.data.users.some((user) => user.persona === id))
      throw new ApiError(401, "NO_SESSION", "Unknown demo persona.");
    this.selectedPersona = id;
  }
  async getIdentity(): Promise<UserIdentity> {
    assertMockEnvironment();
    const user = this.data.users.find((item) => item.persona === this.selectedPersona);
    if (!user) throw new ApiError(401, "NO_SESSION", "Choose a development persona.");
    return {
      tenantId: user.tenantId,
      objectId: user.objectId,
      displayName: user.displayName,
      email: user.email,
    };
  }
}

export class MockMembership implements MembershipProvider {
  constructor(private readonly data: FixtureData) {
    assertMockEnvironment();
  }
  async listForUser(tenantId: string, objectId: string): Promise<Membership[]> {
    return snapshot(
      this.data.memberships.filter(
        (item) => item.tenantId === tenantId && item.objectId === objectId
      )
    );
  }
}

export class MockAuthorisation implements AuthorisationProvider {
  constructor(
    private readonly data: FixtureData,
    private readonly memberships: MembershipProvider
  ) {
    assertMockEnvironment();
  }
  async resolve(identity: UserIdentity): Promise<UserContext> {
    assertMockEnvironment();
    const user = this.data.users.find(
      (item) => item.tenantId === identity.tenantId && item.objectId === identity.objectId
    );
    if (!user?.enabled || !user.internal)
      throw new ApiError(403, "EMPLOYEE_REQUIRED", "An enabled internal employee is required.");
    const memberships = await this.memberships.listForUser(user.tenantId, user.objectId);
    const teams = this.data.teams
      .filter((team) => team.status === "Active")
      .flatMap((team) => {
        const role = user.isGlobalAdmin
          ? "Leader"
          : effectiveRole(
              memberships.filter((item) => item.teamId === team.id).map((item) => item.role)
            );
        return role ? [{ teamId: team.id, name: team.name, role }] : [];
      });
    return {
      user: snapshot(identity),
      isGlobalAdmin: user.isGlobalAdmin,
      canAccessManagementApp: user.isGlobalAdmin || teams.some((team) => team.role !== "Member"),
      teams,
    };
  }
}

export class MockTeams implements TeamRepository {
  constructor(private readonly data: FixtureData) {
    assertMockEnvironment();
  }
  async list(): Promise<Team[]> {
    return snapshot(this.data.teams);
  }
  async get(id: string): Promise<Team | undefined> {
    return snapshot(this.data.teams.find((team) => team.id === id));
  }
}

export class MockTemplates implements TemplateRepository {
  private readonly history = new Map<string, TemplateVersion[]>();
  constructor(private readonly data: FixtureData) {
    assertMockEnvironment();
  }
  async list(): Promise<Template[]> {
    return snapshot(this.data.templates);
  }
  async get(teamId: string, id: string): Promise<Template | undefined> {
    return snapshot(this.data.templates.find((item) => item.teamId === teamId && item.id === id));
  }
  async create(template: Template): Promise<Template> {
    if (
      this.data.templates.some((item) => item.id === template.id && item.teamId === template.teamId)
    ) {
      throw new ApiError(409, "TEMPLATE_EXISTS", "This template already exists.");
    }
    this.data.templates.push(snapshot(template));
    return snapshot(template);
  }
  async replace(template: Template, ifMatch: string): Promise<Template> {
    const index = this.data.templates.findIndex(
      (item) => item.id === template.id && item.teamId === template.teamId
    );
    const current = this.data.templates[index];
    if (!current) throw new ApiError(404, "NOT_FOUND", "Template not found.");
    if (!ifMatch || ifMatch === "*" || current.etag !== ifMatch) {
      throw new ApiError(
        412,
        "STALE_TEMPLATE",
        "This template changed. Your draft is kept; reload the latest version before saving."
      );
    }
    const key = `${current.teamId}/${current.id}`;
    this.history.set(key, [
      ...(this.history.get(key) || []),
      { versionId: current.etag, template: snapshot(current) },
    ]);
    const next = { ...snapshot(template), etag: `"${Number(current.etag.replace(/"/g, "")) + 1}"` };
    this.data.templates[index] = next;
    return snapshot(next);
  }
  async versions(teamId: string, id: string): Promise<TemplateVersion[]> {
    return snapshot(this.history.get(`${teamId}/${id}`) || []);
  }
}

export class MockDirectory implements DirectoryProvider {
  constructor(private readonly data: FixtureData) {
    assertMockEnvironment();
  }
  async searchInternalUsers(search: string): Promise<Page<UserIdentity>> {
    return {
      items: this.data.users
        .filter(
          (user) =>
            user.enabled &&
            user.internal &&
            user.displayName.toLowerCase().includes(search.toLowerCase())
        )
        .map((user) => ({
          tenantId: user.tenantId,
          objectId: user.objectId,
          displayName: user.displayName,
          email: user.email,
        })),
    };
  }
}

export class MockAudit implements AuditProvider {
  constructor() {
    assertMockEnvironment();
  }
  readonly events: AuditEvent[] = [];
  async record(event: AuditEvent): Promise<void> {
    this.events.push(snapshot(event));
  }
}

export class UnconfiguredProvisioning implements ProvisioningProvider {
  async get(operationId: string): Promise<never> {
    requireUuid(operationId, "Operation ID");
    throw new ApiError(
      503,
      "PROVISIONING_NOT_CONFIGURED",
      "Cloud provisioning is not available in M1."
    );
  }
}
