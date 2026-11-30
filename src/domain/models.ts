export type TeamRole = "Leader" | "Editor" | "Member";
export type TemplateStatus = "Published" | "Archived";
export type TeamStatus = "Provisioning" | "Active" | "Failed" | "Disabled";

export interface UserIdentity {
  tenantId: string;
  objectId: string;
  displayName: string;
  email: string;
}

export interface Team {
  id: string;
  key: string;
  name: string;
  description: string;
  status: TeamStatus;
  createdAt: string;
  updatedAt: string;
}

// Protected server configuration; never returned to ordinary template clients.
export interface TeamConfiguration {
  teamId: string;
  siteId: string;
  listId: string;
  leadersGroupId: string;
  editorsGroupId: string;
  membersGroupId: string;
  schemaVersion: number;
  operationId?: string;
}

export interface TeamAccess {
  teamId: string;
  name: string;
  role: TeamRole;
}

export interface UserContext {
  user: UserIdentity;
  isGlobalAdmin: boolean;
  canAccessManagementApp: boolean;
  teams: TeamAccess[];
}

export interface Membership {
  teamId: string;
  tenantId: string;
  objectId: string;
  role: TeamRole;
}

export interface TemplateDraft {
  title: string;
  subject: string;
  bodyHtml: string;
  category: string;
  keywords: string;
  sortOrder: number;
}

export interface Template extends TemplateDraft {
  id: string;
  teamId: string;
  bodyText: string;
  status: TemplateStatus;
  etag: string;
  createdAt: string;
  modifiedAt: string;
  createdByObjectId: string;
  modifiedByObjectId: string;
  archivedAt?: string;
  archivedByObjectId?: string;
}

// SharePoint item IDs and versions are storage metadata, not logical UUIDs.
export interface StoredTemplate {
  template: Template;
  itemId: string;
  storageETag: string;
}

export interface TemplateVersion {
  versionId: string;
  template: Template;
}

export interface ProvisioningStep {
  key: string;
  status: "Pending" | "Running" | "Verified" | "Failed";
  attempts: number;
  completedAt?: string;
}

export interface ProvisioningOperation {
  id: string;
  teamId: string;
  requestedBy: UserIdentity;
  schemaVersion: number;
  status: "Pending" | "Running" | "Succeeded" | "RetryableFailed" | "NeedsReview" | "Failed";
  dispatchState: "Pending" | "Dispatched";
  steps: ProvisioningStep[];
  correlationId: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actorTenantId: string;
  actorObjectId: string;
  action: "TemplateCreated" | "TemplateUpdated" | "TemplateArchived" | "TemplateRestored";
  teamId: string;
  resourceId: string;
  correlationId: string;
  outcome: "Intent" | "Succeeded" | "Failed";
}
