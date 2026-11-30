import {
  AuditProvider,
  AuthProvider,
  AuthorisationProvider,
  EmailTemplatesApi,
  Page,
  TeamRepository,
  TemplateQuery,
  TemplateRepository,
} from "../contracts";
import {
  AuditEvent,
  Team,
  Template,
  TemplateDraft,
  TemplateVersion,
  UserContext,
} from "../../domain/models";
import { ApiError, newId, requireUuid } from "../../domain/errors";
import { canEdit } from "../../domain/policy";
import { sanitizeHtml, textFromHtml, validateDraft } from "../../domain/content";
import { assertMockEnvironment } from "./providers";

export class MockApi implements EmailTemplatesApi {
  constructor(
    private readonly auth: AuthProvider,
    private readonly authorisation: AuthorisationProvider,
    private readonly teams: TeamRepository,
    private readonly templates: TemplateRepository,
    private readonly audit: AuditProvider
  ) {
    assertMockEnvironment();
  }

  async getMe(): Promise<UserContext> {
    assertMockEnvironment();
    return this.authorisation.resolve(await this.auth.getIdentity());
  }

  private async access(teamId: string, write = false): Promise<UserContext> {
    requireUuid(teamId, "Team ID");
    const context = await this.getMe();
    const team = await this.teams.get(teamId);
    if (team?.status !== "Active" || !context.teams.some((item) => item.teamId === teamId)) {
      throw new ApiError(404, "NOT_FOUND", "Team not found or unavailable.");
    }
    if (write && !canEdit(context, teamId)) {
      throw new ApiError(
        403,
        "EDIT_FORBIDDEN",
        "You do not have permission to manage templates in this team."
      );
    }
    return context;
  }

  private safe(template: Template): Template {
    const bodyHtml = sanitizeHtml(template.bodyHtml);
    return { ...template, bodyHtml, bodyText: textFromHtml(bodyHtml) };
  }

  async listTeams(): Promise<Page<Team>> {
    const context = await this.getMe();
    const ids = new Set(context.teams.map((team) => team.teamId));
    return {
      items: (await this.teams.list())
        .filter((team) => team.status === "Active" && ids.has(team.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  async listTemplates(query: TemplateQuery = {}): Promise<Page<Template>> {
    const context = query.teamId ? await this.access(query.teamId) : await this.getMe();
    const status = query.status || "Published";
    if (status !== "Published" && status !== "Archived")
      throw new ApiError(400, "INVALID_STATUS", "Choose published or archived templates.");
    if (query.teamId && status === "Archived" && !canEdit(context, query.teamId)) {
      throw new ApiError(
        403,
        "ARCHIVES_FORBIDDEN",
        "Archived templates are available only to this team's editors and leaders."
      );
    }
    if (query.search && (typeof query.search !== "string" || query.search.length > 1000))
      throw new ApiError(400, "INVALID_SEARCH", "Search must be at most 1,000 characters.");
    const permitted = new Set(
      context.teams
        .filter((team) => status === "Published" || canEdit(context, team.teamId))
        .map((team) => team.teamId)
    );
    const search = (query.search || "").trim().toLocaleLowerCase();
    const items = (await this.templates.list())
      .filter(
        (item) =>
          permitted.has(item.teamId) &&
          (!query.teamId || item.teamId === query.teamId) &&
          item.status === status
      )
      .map((item) => this.safe(item))
      .filter((item) =>
        [item.title, item.subject, item.bodyText, item.category, item.keywords].some((field) =>
          field.toLocaleLowerCase().includes(search)
        )
      )
      .sort(
        (a, b) =>
          a.sortOrder - b.sortOrder || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
      );
    const pageSize = query.pageSize ?? 50;
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
      throw new ApiError(400, "INVALID_PAGE_SIZE", "Page size must be between 1 and 100.");
    if (query.cursor && !/^v1:\d+$/.test(query.cursor))
      throw new ApiError(400, "INVALID_CURSOR", "Invalid page cursor.");
    const start = query.cursor ? Number(query.cursor.slice(3)) : 0;
    if (!Number.isSafeInteger(start))
      throw new ApiError(400, "INVALID_CURSOR", "Invalid page cursor.");
    return {
      items: items.slice(start, start + pageSize),
      nextCursor: start + pageSize < items.length ? `v1:${start + pageSize}` : undefined,
    };
  }

  async getTemplate(teamId: string, templateId: string): Promise<Template> {
    const context = await this.access(teamId);
    requireUuid(templateId, "Template ID");
    const item = await this.templates.get(teamId, templateId);
    if (!item) throw new ApiError(404, "NOT_FOUND", "Template not found.");
    if (item.status === "Archived" && !canEdit(context, teamId))
      throw new ApiError(403, "ARCHIVES_FORBIDDEN", "You cannot access this archived template.");
    return this.safe(item);
  }

  private async mutation(
    context: UserContext,
    item: Template,
    action: AuditEvent["action"],
    save: () => Promise<Template>
  ): Promise<Template> {
    const event: AuditEvent = {
      id: newId(),
      timestamp: new Date().toISOString(),
      actorTenantId: context.user.tenantId,
      actorObjectId: context.user.objectId,
      action,
      teamId: item.teamId,
      resourceId: item.id,
      correlationId: newId(),
      outcome: "Intent",
    };
    await this.audit.record(event);
    let saved: Template;
    try {
      saved = await save();
    } catch (error) {
      await this.audit.record({ ...event, id: newId(), outcome: "Failed" });
      throw error;
    }
    try {
      await this.audit.record({ ...event, id: newId(), outcome: "Succeeded" });
    } catch {
      throw new ApiError(
        503,
        "AUDIT_INCOMPLETE",
        "The change may have completed, but its audit could not be confirmed. Refresh before retrying.",
        event.correlationId
      );
    }
    return this.safe(saved);
  }

  async createTemplate(teamId: string, draft: TemplateDraft): Promise<Template> {
    const context = await this.access(teamId, true);
    const validated = validateDraft(draft);
    const now = new Date().toISOString();
    const item: Template = {
      ...validated,
      id: newId(),
      teamId,
      status: "Published",
      etag: '"1"',
      createdAt: now,
      modifiedAt: now,
      createdByObjectId: context.user.objectId,
      modifiedByObjectId: context.user.objectId,
    };
    return this.mutation(context, item, "TemplateCreated", () => this.templates.create(item));
  }

  async updateTemplate(
    teamId: string,
    templateId: string,
    draft: TemplateDraft,
    ifMatch: string
  ): Promise<Template> {
    const context = await this.access(teamId, true);
    const current = await this.getTemplate(teamId, templateId);
    const item = {
      ...current,
      ...validateDraft(draft),
      modifiedAt: new Date().toISOString(),
      modifiedByObjectId: context.user.objectId,
    };
    return this.mutation(context, item, "TemplateUpdated", () =>
      this.templates.replace(item, ifMatch)
    );
  }

  private async transition(
    teamId: string,
    templateId: string,
    ifMatch: string,
    archive: boolean
  ): Promise<Template> {
    const context = await this.access(teamId, true);
    const current = await this.getTemplate(teamId, templateId);
    const status = archive ? "Archived" : "Published";
    if (current.status === status) return current;
    const now = new Date().toISOString();
    const item: Template = {
      ...current,
      status,
      modifiedAt: now,
      modifiedByObjectId: context.user.objectId,
      archivedAt: archive ? now : undefined,
      archivedByObjectId: archive ? context.user.objectId : undefined,
    };
    return this.mutation(context, item, archive ? "TemplateArchived" : "TemplateRestored", () =>
      this.templates.replace(item, ifMatch)
    );
  }

  async archiveTemplate(teamId: string, templateId: string, ifMatch: string): Promise<Template> {
    return this.transition(teamId, templateId, ifMatch, true);
  }
  async restoreTemplate(teamId: string, templateId: string, ifMatch: string): Promise<Template> {
    return this.transition(teamId, templateId, ifMatch, false);
  }
  async listVersions(teamId: string, templateId: string): Promise<Page<TemplateVersion>> {
    await this.access(teamId, true);
    await this.getTemplate(teamId, templateId);
    return {
      items: (await this.templates.versions(teamId, templateId)).map((version) => ({
        ...version,
        template: this.safe(version.template),
      })),
    };
  }
}
