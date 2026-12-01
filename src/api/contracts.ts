import {
  AuditEvent,
  Membership,
  ProvisioningOperation,
  Team,
  Template,
  TemplateDraft,
  TemplateStatus,
  TemplateVersion,
  UserContext,
  UserIdentity,
} from "../domain/models";

export const API_VERSION = "1";
export const API_BASE_PATH = "/api/email-templates";

export interface Page<T> {
  items: T[];
  nextCursor?: string;
}

export interface TemplateQuery {
  teamId?: string;
  search?: string;
  status?: TemplateStatus;
  cursor?: string;
  pageSize?: number;
}

export interface EmailTemplatesApi {
  getMe(): Promise<UserContext>;
  listTeams(): Promise<Page<Team>>;
  listTemplates(query: TemplateQuery): Promise<Page<Template>>;
  getTemplate(teamId: string, templateId: string): Promise<Template>;
  createTemplate(teamId: string, draft: TemplateDraft): Promise<Template>;
  updateTemplate(
    teamId: string,
    templateId: string,
    draft: TemplateDraft,
    ifMatch: string
  ): Promise<Template>;
  archiveTemplate(teamId: string, templateId: string, ifMatch: string): Promise<Template>;
  restoreTemplate(teamId: string, templateId: string, ifMatch: string): Promise<Template>;
  listVersions(teamId: string, templateId: string): Promise<Page<TemplateVersion>>;
}

export interface AuthProvider {
  getIdentity(): Promise<UserIdentity>;
}
export interface AuthorisationProvider {
  resolve(identity: UserIdentity): Promise<UserContext>;
}
export interface DirectoryProvider {
  searchInternalUsers(search: string): Promise<Page<UserIdentity>>;
}
export interface TeamRepository {
  list(): Promise<Team[]>;
  get(teamId: string): Promise<Team | undefined>;
}
export interface TemplateRepository {
  list(): Promise<Template[]>;
  get(teamId: string, templateId: string): Promise<Template | undefined>;
  create(template: Template): Promise<Template>;
  replace(template: Template, ifMatch: string): Promise<Template>;
  versions(teamId: string, templateId: string): Promise<TemplateVersion[]>;
}
export interface MembershipProvider {
  listForUser(tenantId: string, objectId: string): Promise<Membership[]>;
}
export interface ProvisioningProvider {
  get(operationId: string): Promise<ProvisioningOperation>;
}
export interface AuditProvider {
  record(event: AuditEvent): Promise<void>;
}

export interface ApplicationRuntime {
  api: EmailTemplatesApi;
  authentication?: {
    signIn(): Promise<void>;
    subscribe(listener: () => void): () => void;
  };
  development?: {
    personas: { id: string; label: string }[];
    selectedPersona: string;
    selectPersona(id: string): void;
  };
}
