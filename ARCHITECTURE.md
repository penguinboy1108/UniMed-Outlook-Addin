# UniMed Email Template Management — Architecture

**Version:** 1.0 — approved design baseline  
**Date:** 30 November 2026  
**Status:** Approved direction; implementation and technical validation pending  
**Audience:** Automation Engineering, Solutions Architecture, Technology, Security, and coding agents

This document records the agreed target architecture. `IMPLEMENTATION_PLAN.md` defines the delivery sequence, release gates and acceptance criteria. Existing platform conventions take precedence over illustrative resource and directory names, but changes to the architectural decisions require review. No production resources or permissions have been changed by preparing this specification.

## 1. Purpose and scope

Account Care needs centrally managed reusable email responses that staff can insert into existing Outlook replies. Classic Outlook must remain supported because the business relies on its current Intellimin Activity Notes workflow. The native shared My Templates capability was not a viable solution for the Classic Outlook team. The custom Office.js proof of concept has been reported successful by the project owner; the actual source and detailed test evidence still need to be inspected.

Build an organisation-wide, configuration-driven service, not an Account Care-specific application. A logical Team is a business template library and permission boundary; it is not a Microsoft Teams team, an Entra department or necessarily an organisational reporting unit. Staff can belong to several logical teams and have different roles in each. Account Care is the first intended production pilot.

### In scope

- One Outlook add-in for all authorised staff, with Classic Outlook as the primary compatibility target and New Outlook/Outlook on the web as supported targets subject to testing.
- Search, preview and insert templates into the current compose/reply body; preserve the rest of the message, including signatures and conversation history.
- In-Outlook creation, editing, archiving and restoration for authorised editors, leaders and application administrators.
- A separate Management App on the existing Internal Apps Platform, restricted to application administrators, team leaders and editors.
- Self-service team creation, team-level membership and role management, independent SharePoint lists and version history.
- One dedicated Function App for this business application, with app-level Managed Identity, HTTP APIs and asynchronous provisioning workers.
- Entra security groups as the authoritative source of access; SharePoint native permissions enforce corresponding direct-list access.
- Configuration-driven onboarding, audit, recovery and security checks.

### Out of scope for the first release

No Logic Apps, Power Automate, Durable Functions, separate SQL database, AI, automatic sending, mailbox ingestion, automatic email classification, automatic modification of an existing reply subject, complex approval workflow, attachments in templates, or creation of Microsoft Teams teams/sites per logical team. No migration of personal My Templates is assumed. No changes to Intellimin are in scope. New capabilities require an explicit design decision.

## 2. Architecture decisions

| ID | Decision | Status |
|---|---|---|
| ADR-001 | One organisation-wide Office.js add-in; retain the working add-in-only XML manifest and GUID. | Agreed |
| ADR-002 | Outlook is the normal employee interface; management website is optional for editors and restricted to authorised managers/editors. | Agreed |
| ADR-003 | Use the Internal Apps Platform conventions; platform-level and business-app Function Apps remain independent. | Agreed |
| ADR-004 | One dedicated Function App for this solution, including HTTP, Queue and Timer functions; no separate provisioning app initially. | Agreed |
| ADR-005 | Use system-assigned Managed Identity for this app's service calls; never grant these permissions to the platform's common Function App. | Agreed, permissions subject to approval |
| ADR-006 | App-only backend access with server-enforced user/team RBAC; no end-user Microsoft Graph mail permissions. | Agreed baseline, security approval required |
| ADR-007 | Entra security groups are the sole membership source. One application Global Admin group plus three groups per logical team. | Agreed |
| ADR-008 | One independently permissioned template list per team on a dedicated, restricted SharePoint site. | Agreed baseline, site allocation pending |
| ADR-009 | Queue-triggered provisioning with Blob checkpoints, locks and reconciliation. No Logic Apps or Durable Functions in v1. | Agreed |
| ADR-010 | Standard SharePoint list schema and permission definitions are version-controlled; registry stores stable resource IDs. | Agreed |
| ADR-011 | Archive instead of hard delete; SharePoint version history enabled. | Agreed |
| ADR-012 | Default All Teams; searchable team combobox plus independent title/subject/body search. | Agreed |
| ADR-013 | Global Admin creates a team using only name, initial leader and optional description; provisioning supplies all other resources. | Agreed |
| ADR-014 | Team Leader manages members and editors via the app; Technology retains group ownership. | Agreed baseline, governance approval pending |
| ADR-015 | Outlook NAA/MSAL and existing platform SSO converge on one trusted backend user identity model. | Target; compatibility spike required |
| ADR-016 | Use the current platform's deployment, monitoring and infrastructure conventions rather than introduce a second general-purpose platform. | Agreed |

## 3. System topology and trust boundaries

```mermaid
flowchart TB
    O[Outlook add-in\nReact + Office.js] -->|Entra API access token| API
    M[Management App\nInternal Apps Platform] -->|Existing trusted SSO / API auth| API
    subgraph APP[Dedicated Email Template Management Function App]
        API[HTTP API\nAuthN / team RBAC / business services]
        Q[Provisioning Queue Worker]
        R[Reconciliation Timer + Poison Handler]
    end
    API -->|enqueue operation reference| QUEUE[Azure Queue Storage]
    QUEUE --> Q
    API --> STATE[Azure Blob Storage\nOperation records / checkpoints / locks]
    Q <--> STATE
    R <--> STATE
    R --> QUEUE
    API -->|app-only service identity| ENTRA[Microsoft Graph / Entra ID]
    Q -->|app-only service identity| ENTRA
    API -->|app-only service identity| SP[Dedicated SharePoint site\nTeam Registry / Audit / Team lists]
    Q -->|app-only service identity| SP
    APP --> MON[Application Insights]
```

The provisioning queue and blob state are infrastructure resources outside the Function App runtime; the workers are deployed inside that app. The platform's own Function App does not receive this application's directory or SharePoint permissions. Both frontends use the same business API and authorisation policies. Staff do not need to open the platform or Management App to insert a template.

### Deployment units

| Unit | Responsibility |
|---|---|
| Outlook add-in frontend | Independently buildable and hostable React/TypeScript task pane; Office.js adapter and XML manifest; approved HTTPS origin. |
| Management App frontend | Platform-native admin UI, using existing routing, design, authentication and deployment conventions. |
| Dedicated business Function App | HTTP API, Graph/SharePoint adapters, queue worker, poison worker, reconciliation timer and audit services. |
| Azure Storage | Business provisioning queue, poison queue, checkpoint container; host storage according to existing platform practice. |
| Entra ID | Single-tenant user sign-in, custom API registration, client registrations as necessary, security groups, and Managed Identity service principal. |
| SharePoint | One restricted site per environment; central registry and audit list; independent team template lists. |
| Monitoring | Existing Application Insights/alerts and operational runbook; no customer message bodies in telemetry. |

Illustrative names: `func-email-templates-dev`, `email-template-provisioning`, `email-template-provisioning-poison`, `email-template-operations`. Use actual platform naming and infrastructure-as-code conventions. DEV and PROD must use separate identities, app registrations/configuration, queues, storage state and SharePoint resources. Do not copy real customer email data into DEV.

## 4. Identity and security architecture

### 4.1 User authentication

- Entra tenant and user object ID (`tid` + `oid`) identify the employee. Display name and email are presentation data, not stable keys.
- Management App: reuse the platform's existing SSO/Easy Auth and trusted API pattern after inspecting its code and deployment configuration. The current platform Function App must not receive or proxy privileged operations without validated business authorisation.
- Outlook: use MSAL.js Nested App Authentication (NAA) to acquire a delegated access token for the custom Email Templates API, not a Graph token or an ID token. Check runtime/client support; validate an approved interactive fallback via Office Dialog API or a platform-compatible OAuth flow if necessary. Do not revive retired Exchange Online identity/callback tokens.
- Confirm the deployed API ingress can accept both clients safely. If the SWA-linked API cannot accept direct bearer tokens from Outlook, design an approved authenticated ingress to the same Function App; do not bypass platform protections. Validate issuer, tenant, signature, expiry, audience, expected delegated scope and approved client identity as applicable. Never trust arbitrary `X-MS-CLIENT-PRINCIPAL` or other caller-supplied identity headers; only accept identity metadata from a demonstrably trusted platform ingress.
- Set explicit allowed origins, HTTPS and suitable CSP. CORS is not authentication. No client secrets, storage keys, function keys or Managed Identity credentials in either browser client.
- Ordinary staff may load add-in assets and access their authorised template endpoints, but must not be authorised to access Management App routes/data. Global Admin, Leader and Editor access to the management site is controlled server-side as well as in navigation. One user's role in one team cannot unlock another team's data.
- Never infer the actor's identity or permissions from the Outlook From address, shared mailbox or a role supplied by the frontend.

### 4.2 Service identity and permission envelope

Use the dedicated app's system-assigned Managed Identity for Graph, SharePoint and business storage calls. In production prefer explicitly selecting that identity; local development uses mocks or an explicitly authorised DEV identity. The service identity is distinct from the user identity. Every request must pass user-level authorisation before the service identity accesses business resources.

**Important security boundary:** all code running inside this Function App can potentially use its Managed Identity, including HTTP functions. The identity cannot be scoped to an individual function by convention or module separation. The dedicated app isolates unrelated apps, not its own HTTP code from its workers. If Security requires stronger isolation, move privileged operations to a separate worker Function App or approved equivalent; that is an explicit architecture change, not a requirement for the initial baseline.

| Resource | Candidate grant | Reason / scope |
|---|---|---|
| Microsoft Graph | Application `Group.Create` | Create standard security groups, with controlled owners at creation. |
| Microsoft Graph | Application `GroupMember.ReadWrite.All` | Read groups/members and maintain direct user memberships. Directory-wide capability for eligible groups; NOT resource-limited to groups created by this app. |
| Microsoft Graph | Application `User.Read.All` | Directory picker, user status/type validation, initial user ownership/membership at creation. Evaluate narrower alternatives if requirements permit. |
| Microsoft Graph | Application `Sites.Selected` + explicit site grant | Read/write and provision lists on the approved dedicated site only. Validate required resource role. |
| SharePoint Online REST | Application `Sites.Selected` + explicit site grant | Candidate for list role assignments, custom permission levels and versioning; obtain the correct SharePoint audience token and validate support for each operation. |
| Business Queue Storage | Scoped queue data roles sufficient for send, trigger receive/process/delete and poison handling; `Storage Queue Data Contributor` is an initial candidate | Limit scope to provisioning and poison queues as far as the binding and infrastructure permit. |
| Business Blob Storage | `Storage Blob Data Contributor` | Checkpoint records and leases on designated container(s). |
| Functions host storage / deployment | Existing platform-defined roles and connections | Host storage requirements differ by plan, trigger and extension; do not assume business-container permissions are sufficient. |

Microsoft Graph/SharePoint application roles are assigned to the Managed Identity's service principal by authorised administrators; they are not Azure subscription IAM roles. Selected site access requires both the API grant and an explicit site resource grant (target `fullcontrol` for provisioning, subject to validation). Use Graph and SharePoint tokens for their respective audiences. Do not give the service permission to grant itself new site access. A dedicated site and selected grant do not restrict Graph directory permissions to team groups.

The candidate matrix is not an approved grant request. Prove each required endpoint in DEV, record the effective grants and obtain Security/Technology approval. Do not automatically escalate to `Directory.ReadWrite.All`, `Group.ReadWrite.All`, `Sites.FullControl.All`, `User.ReadWrite.All`, role-management permissions, `Mail.ReadWrite` or `Mail.Send`. If group owner changes after creation require additional grants, keep that action with Technology rather than expanding the application permission set by default. Use configured, approved human governance owners at group creation where practical; validate the app-only owner configuration and retain a recovery owner. Never grant self-service control of Global Admin membership.

### 4.3 Entra group model and RBAC

One pre-created application admin security group (configured by object ID): `SG-EmailTemplates-GlobalAdmins`. This is **not** the Entra Global Administrator directory role.

Each logical team provisions three standard, non-role-assignable, assigned-membership security groups (not M365 groups, dynamic groups or mail-enabled groups):

- `SG-EmailTemplates-<team-key>-Leaders`
- `SG-EmailTemplates-<team-key>-Editors`
- `SG-EmailTemplates-<team-key>-Members`

Use deterministic names plus a stable resource correlation identifier; names are for humans and are not proof of ownership or uniqueness. All routing uses stored object IDs. Groups have controlled governance owners; a Team Leader is a member of the Leaders group, not automatically an Entra group owner. Members and editors are managed via the Management App and the backend service identity. The app supports direct internal enabled user memberships only; nested groups and external guests are not supported in v1. Entra administrators must follow this policy. Detect and report unexpected group objects/membership as drift rather than silently broadening access. If using transitive membership APIs, explicitly reconcile the direct-membership policy with SharePoint effective access; direct membership is the baseline.

| Operation | Application Global Admin | Team Leader | Template Editor | Team Member |
|---|---|---|---|---|
| View/search/insert published templates | All active teams | Own active teams | Own active teams | Own active teams |
| Create/edit/archive/restore templates | All | Own | Own | No |
| View template version history | All | Own | Own | No via app |
| Manage business categories | All | Own | No separate category administration | No |
| Manage Members and Editors | All | Own | No | No |
| Assign/replace Leaders | All | No | No | No |
| Create/rename/disable teams; retry provisioning | Yes | No | No | No |
| Management App | Yes | Yes | Yes (template functions) | No |
| View team audit entries | All | Own, relevant business events | Own template history | No |
| Change API/site/group-owner configuration | Technology-controlled deployment only | No | No | No |

For each team, effective role precedence is Leader > Editor > Member > None. Global Admin overrides team roles only within this application; does not grant tenant administration. A person can be Leader for one team, Editor for a second and Member for a third. Check the requested team, operation and target before every read/write. Do not allow edits to the GlobalAdmins group or arbitrary directory groups via any business endpoint. Resolve resource IDs only from the protected registry. Use a bounded membership cache for reads (initial proposed maximum 60 seconds); revalidate sensitive writes/membership changes and invalidate affected cache entries. Account disablement, group updates and SharePoint may have propagation delays; fail closed when authorisation cannot be established. Do not promise instantaneous revocation of previously downloaded content.

When moving a person between roles, preserve correct effective access and avoid silently removing unrelated roles; explicitly model each membership or a deliberate role-replacement command. Leaders can alter only Members and Editors in their own active teams. Global Admin can change Leaders, but cannot leave an active team with no leader through normal operations. Role changes spanning multiple Graph calls must be verified; report partial outcomes and reconcile. Remove a group membership using `DELETE /groups/{groupId}/members/{userId}/$ref`, never delete the user object.

## 5. Data and configuration

### 5.1 Configuration layers

| Layer | Authority | Examples |
|---|---|---|
| Environment | Platform infrastructure / secure app settings | Tenant ID, API audience and client IDs, site ID/URL, central list IDs, admin group ID, storage endpoints, allowed origins, governance owner IDs. |
| System | Version-controlled schema and permission definitions | Template fields, role policy, list permission level, naming scheme, schema version, queue settings. |
| Business | Team Registry + Entra membership + team lists | Teams, descriptions, data-source IDs, team roles, templates, optional categories and keywords. |

No hard-coded business team, staff email, group ID, SharePoint list ID or mailbox name in production logic. A schema change goes through Git and deployment; adding a team or changing membership is runtime configuration. Do not create a second membership database. A temporary permission cache is not a source of truth.

### 5.2 Dedicated SharePoint site

One Technology-approved, initially restricted site per environment, containing:

- `TeamRegistry` — protected metadata and resource mapping.
- `SystemAuditLog` — protected application audit events.
- `EmailTemplates-<team-key>` — one list per logical team; identical versioned schema.

The parent site's default permissions must not expose data to unauthorised staff during provisioning. Staff receive only necessary list access and any required parent Limited Access; avoid blanket site membership. Do not allow normal users to edit the registry, audit list, or list permission assignments. Data and access separation is verified before activating each team.

### 5.3 Team Registry logical schema

| Field | Type / requirement |
|---|---|
| TeamId | UUID stored as stable unique identifier; immutable |
| TeamKey | Normalised unique key, collision-safe; immutable after reservation |
| TeamName | Human-readable name; required, editable |
| Description | Optional multiline text |
| SiteId, ListId | Stable SharePoint identifiers; required before activation |
| LeadersGroupId, EditorsGroupId, MembersGroupId | Stable Entra object IDs; required before activation |
| SchemaVersion | Integer, required before activation |
| Status | `Provisioning`, `Active`, `Failed`, `Disabled` |
| OperationId | Current or latest provisioning operation ID |
| CreatedByObjectId | Requesting employee ID |
| CreatedAt, UpdatedAt | UTC timestamps |
| MailboxAddresses | Optional future recommendation metadata; not an access rule |

SharePoint does not provide a generic GUID column in all creation interfaces: implement UUID logical fields with supported text columns and enforce uniqueness/indexing where supported. Record actual internal field names and IDs. TeamKey reservation in Blob Storage is atomic and protects concurrent creates; mirror the unique key in the registry. Existing resource IDs remain unchanged when a team display name is changed. Do not assume group display names are unique. No physical deletion of teams/groups/lists via normal UI; disable instead. Disabled blocks normal API usage; direct SharePoint access is a separate ACL concern. If a team is decommissioned or its direct access must be removed, use an explicitly authorised administrative procedure to revoke list role assignments, retain data and record the action. Do not claim that a status flag revokes direct list permissions.

### 5.4 Team template list logical schema

| Field | Type / requirement |
|---|---|
| TemplateId | UUID, unique within the list; immutable |
| Title | Required text; display name of template |
| Subject | Optional text; searchable, not automatically inserted into replies |
| BodyHtml | Required rich-text body; sanitised on API write and before rendering/insertion |
| BodyText | Derived plain-text representation for search and plain-text insertion |
| Category | Optional text business category; not a separate permission boundary |
| Keywords | Optional text/multiline keywords |
| Status | `Published` or `Archived`; default Published |
| SortOrder | Optional number; stable secondary sort by title and ID |
| CreatedByObjectId, ModifiedByObjectId | Application actor IDs, where the API made the change |
| ArchivedByObjectId, ArchivedAt | Application archival actor/time, nullable |
| Created, Modified, Author, Editor | SharePoint native fields; do not recreate under conflicting names |

Use the SharePoint item ID and ETag for storage operations; the API identifies templates by the logical `(TeamId, TemplateId)` pair. Versioning enabled and verified for every list. Retention/version count follows UniMed governance; do not invent a production retention policy. Use a supported rich-text field mode, and confirm Graph/REST round trips preserve supported formatting. No executable HTML, remote trackers, arbitrary external media or unsafe links. Allow safe basic formatting, lists, links and tables as validated. No attachment support in v1.

Direct SharePoint edits can leave BodyText stale or introduce untrusted HTML. Derive searchable text from current sanitised BodyHtml (or detect/rebuild the derived value) rather than rely on a stale index. Treat template actor fields as informational when edited directly; they are not authorisation evidence. App-only writes may show the service identity in native Author/Editor, so the separate audit log records the actual API actor. Direct SharePoint changes use native version/audit data, not automatically the application's audit list.

### 5.5 SharePoint list permissions

Break inheritance on each team list and apply role assignments to the resolved Entra security group principals. Use SharePoint-native permission administration (REST where required), not Graph app-permission assignments as a substitute for user/group ACLs. Resolve SharePoint principal and role definition IDs in the configured site; never assume Entra object IDs are SharePoint principal IDs. Verify the actual ACL.

| Principal | Intended list data permission |
|---|---|
| Application GlobalAdmins | Read/create/edit items, archive/restore; no routine hard delete or ACL management |
| Leaders and Editors groups | Same template item permissions on own list only |
| Members group | Read only on own list |
| Technology/site governance | Required controlled administration/recovery |
| Dedicated service identity | Selected site role sufficient for provisioning and app operations |

Use approved custom permission level (e.g. `Email Template Contributor`) that permits View/Add/Edit items and View Versions but not Delete Items, Delete Versions, Manage Lists or Manage Permissions. Verify effective access, including other site memberships and SharePoint owner/admin overrides. The archive state is business visibility, not a data confidentiality boundary: users with direct list read permissions may see archived items and potentially version history under native Read permissions. Restricting archives/history at the data layer would require a separate approved model. In v1, do not expose archives to ordinary members via the add-in API.

## 6. Frontend requirements

### 6.1 Outlook add-in

- Preserve working XML manifest and add-in GUID, compose command surface, shared-mailbox support and minimum Office item permission required for insertion (`ReadWriteItem` target). Do not use COM/VSTO, require mailbox account promotion, or change Windows registry policy. Verify actual manifest and Office requirement sets against current clients.
- Default team selector: `All Teams`. Use a keyboard-accessible searchable combobox containing only authorised active teams. One team selection filters the results, with no mandatory team selection at startup.
- Independent template search box searches case-insensitive substring matches in Title, Subject, current plain-text body, Category and Keywords. Combine team and text filters; no AI or external index. Show team label for every result, loading/empty/error states, stable sorting, preview and an Insert action. Paginate upstream SharePoint results; never silently truncate accessible templates. Client-side filtering of a complete, already authorised small dataset is acceptable initially; avoid persistent browser storage of template bodies and clear data on account/session changes. Scale to server-side filtering only when measured need justifies it.
- Ordinary members can read, search, preview and insert; no management-site dependency. Editor/Leader/Admin can create, edit, archive, restore in their permitted teams from Outlook. For New Template under All Teams, require explicit selection of an editable target team; do not default to an unrelated team. Role-scoped controls do not replace backend security.
- Rich-text editor with preview and save validation, explicit archive confirmation and an archived view restricted by API role. Version history in management UI; in-Outlook history may be added later if useful.
- Use existing Office.js insertion implementation, verify `body.getTypeAsync` and `body.setSelectedDataAsync` for HTML/plain-text compose contexts. Insert at selection/cursor; replacement of selected text is intentional and documented; never overwrite the full body as a fallback. Preserve signatures and original thread when not selected. Do not change existing subject or recipients or send mail. On failure, display a clear error and permit manual retry; no claim of success before callback confirms it. Test inline replies and pop-out as supported, personal and shared mailboxes, and Intellimin Activity Notes.
- No API call needs customer message content. Do not read or send unrelated mail, attachments or mailbox data.

### 6.2 Management App

Use the existing platform UI, navigation, accessibility, authentication and deployment patterns. Access: Global Admin, Leader or Editor with at least one authorised management scope. Ordinary members should receive an access-denied result at both route and API boundaries.

| View | Capabilities |
|---|---|
| Teams | Global Admin all teams; Leader/Editor only their authorised management teams. Filter status; link to details. |
| Create Team | Global Admin only: Team Name (required), Team Leader (required directory picker), Description (optional). No mandatory group/list/site IDs or member roster. |
| Team Details | Overview, leaders, editors, members and templates; membership management only for admin/leader as allowed. Leader selection/change is Global Admin-only. |
| Templates | Create/edit/archive/restore, safe rich text, per-team filter, version history and conflict feedback. |
| Provisioning | Global Admin operation progress, step statuses, correlation IDs, safe retries and manual-review states. |
| Audit | Scoped application audit trail; no raw credentials, sensitive stack traces or unauthorised team metadata. |

Directory picker searches active internal employees and selects an object ID, displays name/email, rejects free-text unresolved users. No employee directory endpoint for ordinary template-only users. Leaders add editors/members after provisioning; the Global Admin need not know the team roster. A category is a label within a team, not another Entra group or SharePoint list. Avoid a separate category service in v1 unless required by the actual UI; derive labels from templates or a simple validated configuration. Editors may choose an approved category for templates.

## 7. Backend services and API contract

Use the platform's runtime/language and function registration conventions, ideally TypeScript if consistent with the existing platform. Keep HTTP handlers thin, use shared validation and policy enforcement, separate Office.js interaction from API/repository logic, and put Graph/SharePoint/Storage details behind provider interfaces. Both clients consume one versioned contract; generate or share types without forcing an unrelated repository reorganisation.

Services: `AuthService`, `AuthorisationService`, `DirectoryService`, `TeamService`, `TemplateService`, `MembershipService`, `ProvisioningService`, `AuditService`; repositories for teams, templates, group membership and operation state; Office insertion adapter only in add-in. Mock providers must be development/test-only and impossible to enable in PROD.

All routes below are logical paths under `/api/email-templates` (adapt to approved platform routing without changing policy). Error semantics: 401 unauthenticated, 403 forbidden, 404 for missing/not-disclosed resources, 409 conflicts, 412 stale ETag, 429 throttled where appropriate, 503 dependency unavailable. Stable structured error code, safe message and correlation ID; no secrets or raw Graph responses to browser. Define pagination and API versioning using existing platform conventions.

| Method / path | Authorisation / behaviour |
|---|---|
| `GET /me` | Authenticated employee; effective roles and management eligibility, no raw resource IDs beyond business IDs. |
| `GET /teams` | Authorised active teams; explicitly scoped management view may show inactive/provisioning states to Global Admin. |
| `POST /teams` | Global Admin; reserve team, persist job, enqueue; returns 202 and operation ID. Require idempotency key. |
| `PATCH /teams/{teamId}` | Global Admin; editable metadata/status only; no arbitrary infrastructure mapping changes. |
| `GET /teams/{teamId}/members` | Global Admin or own Leader; role memberships and paging. |
| `PUT /teams/{teamId}/members/{userId}/{role}` | Idempotently add role; Leader can add Member/Editor only; Global Admin also Leader. |
| `DELETE /teams/{teamId}/members/{userId}/{role}` | Remove only specified group relationship, with last-leader safeguard. |
| `PUT /teams/{teamId}/leader` | Global Admin; explicit leader replacement workflow with verification; not a blind multi-group overwrite. |
| `GET /templates` | Published templates from all authorised active teams (optional team/search/page filters). No unauthorised data even when filtering client-side. |
| `GET /teams/{teamId}/templates` | Published by default; archived queries only for authorised editors/leader/admin. |
| `GET /teams/{teamId}/templates/{templateId}` | Scope and status checks; safe preview. |
| `POST /teams/{teamId}/templates` | Global Admin/own Leader/Editor; server sanitises HTML and computes search text. |
| `PATCH /teams/{teamId}/templates/{templateId}` | Same write roles; require If-Match or equivalent concurrency token. |
| `POST /teams/{teamId}/templates/{templateId}/archive` | Same write roles; state transition, actor/time, idempotent and audited. |
| `POST /teams/{teamId}/templates/{templateId}/restore` | Same write roles; state transition, conflict protection and audit. |
| `GET /teams/{teamId}/templates/{templateId}/versions` | Global Admin/own Leader/Editor; verify list and item mapping. |
| `POST /teams/{teamId}/templates/{templateId}/versions/{versionId}/restore` | Optional if implemented in first pilot; authorised, audited restore as a new current version. No history deletion. |
| `GET /directory/users` | Scoped admin/leader directory picker; minimum fields, rate limit, page results. |
| `GET /provisioning/{operationId}` | Global Admin; durable status; no sensitive resource credentials. |
| `POST /provisioning/{operationId}/retry` | Global Admin; resume original job, only valid retryable state; revalidate request. |
| `GET /audit` | Global Admin or appropriate team-scoped management access. |

No normal DELETE endpoint for templates, teams, Entra groups or users. No API takes arbitrary SharePoint URLs or raw group IDs from ordinary business clients.

Example `POST /teams` request:

```json
{
  "name": "Account Care",
  "leaderObjectId": "<directory-user-object-id>",
  "description": "Shared email response templates"
}
```

Example 202 response:

```json
{
  "teamId": "<uuid>",
  "operationId": "<uuid>",
  "status": "Pending"
}
```

Example `/me` response (illustrative):

```json
{
  "user": { "objectId": "<oid>", "displayName": "Example User", "email": "<work-email>" },
  "isGlobalAdmin": false,
  "canAccessManagementApp": true,
  "teams": [
    { "teamId": "<uuid-a>", "name": "Account Care", "role": "Leader" },
    { "teamId": "<uuid-b>", "name": "Claims", "role": "Member" }
  ]
}
```

## 8. Asynchronous team provisioning

Use the existing PMO provisioning workflow as a design reference for request normalisation, identity validation, resource readiness, step verification, partial-failure reporting and safe retries. Do not copy its Microsoft Teams creation, channels, template file copying, connectors, production IDs or Logic App implementation. In this solution, all work is implemented in the dedicated Function App.

### 8.1 Request and durable state

1. Authenticate Global Admin; validate input and leader as enabled internal user; normalise name and check uniqueness. Reserve a stable TeamId and TeamKey atomically using a conditional Blob create or equivalent platform-supported atomic operation. Protect against duplicate submissions, including reuse of idempotency key with a different payload.
2. Persist the validated operation record and registry state before dispatch. Record separate dispatch state or outbox marker. Enqueue only `{ operationId, teamId, schemaVersion }`; no user tokens, directory credentials or full request in queue messages. Return 202 only once durable acceptance is established; if immediate enqueue fails, reconciliation must find and dispatch the durable pending record.
3. Queue worker loads canonical job state, checks identifiers match, acquires/renews a per-team distributed lease and verifies eligibility of the operation. Recheck initiator authorisation before starting a new operation or manually retrying; if no longer authorised, pause for Global Admin review. Use validated persisted intent, not queue-supplied role assertions.
4. Persist checkpoints before/after external side effects. Record resource IDs and unique correlation markers; no reliance on resource display name alone. Verify actual external state on resume. Complete only after all steps verified; keep failed/incomplete teams unavailable to normal users. Notify through the management UI and approved monitoring channels; no email sending permission is required for provisioning.

### 8.2 Provisioning steps

| Step | Work / verification |
|---|---|
| 01 | Validate request, leader, configured site, approved owners and schema version. |
| 02 | Reserve team and create protected registry entry as Provisioning. |
| 03–05 | Create or reconcile Leaders, Editors and Members groups; assign approved governance owner(s) during creation; verify group type and stored IDs. |
| 06 | Create/reconcile team list on configured site, under restricted parent permissions; persist list ID. |
| 07 | Apply required schema, indexes and supported unique fields using schema-as-code; verify actual internal names and types. |
| 08 | Apply/verify version history and required configuration. |
| 09 | Break list inheritance and assign approved native permission level to correct group principals and governance roles; verify no unexpected broad access. |
| 10 | Assign leader to Leaders group; verify direct membership. |
| 11 | Reconcile IDs, owners, ACLs, schema, versioning and leader; use approved test access checks. |
| 12 | Mark registry Active, finalise operation/audit; only then expose team in normal APIs. |

Use bounded steps within the Function App's actual timeout; if necessary, enqueue a continuation after checkpointing rather than exceed the hosting plan limits. Use SDK/service `Retry-After` for transient throttling and bounded exponential backoff/jitter. Do not keep an HTTP request open during provisioning. SWA-routed APIs have a 45-second request limit; asynchronous operation also protects clients from disconnects.

### 8.3 Operation record and states

Blob paths are illustrative: `operations/{operationId}.json`, `reservations/{normalisedTeamKey}.json`, `locks/{teamId}`. Keep state private; store relevant timestamps, operation/team IDs, requestedBy, validated intent, schema version, status, current step, attempts, completed step records, external resource IDs, retry classification, correlation ID, dispatch state, lock/checkpoint metadata and redacted error summary. Use ETags/conditional writes and leases. Do not store secrets or full customer emails.

Operation state: `Pending -> Running -> Succeeded`; failures may become `RetryableFailed`, `NeedsReview` (unknown external result or permission/config error), or `Failed` (exhausted). Manual retry transitions the same eligible operation back to Pending after authorisation and lock checks. Registry states are separate: `Provisioning -> Active` or `Failed`, with `Disabled` for administrative suspension. No normal read/edit APIs on non-Active teams; management can inspect safely. If state updates between storage and registry fail, reconciliation repairs the mismatch and verifies before reporting success.

### 8.4 Reliability and failure handling

| Condition | Required behaviour |
|---|---|
| Duplicate queue delivery or simultaneous workers | A renewable distributed lock and conditional state writes prevent concurrent execution; step re-verification ensures replay is safe. Batch size alone is insufficient across scale-out. |
| Group/list create succeeds but response or checkpoint is lost | Reconcile against the operation's stable correlation marker, stored IDs, expected site and group properties. If not uniquely attributable, mark NeedsReview. Never blindly create again, reuse an unrelated same-name resource or delete suspected orphans. |
| Blob/registry write succeeds, queue dispatch fails | Timer scans durable pending/outbox records and re-enqueues eligible work; duplicates are safe. |
| Function restarts / transient network or 429/5xx | Resume verified checkpoints; bounded retries, respect Retry-After; no unbounded loops. |
| 403 / bad configuration / unexpected permissions | Record safe error, pause for authorised intervention; do not widen permissions automatically. |
| Retry exhaustion | Poison queue handler records operation failure and raises an alert. A stale poison message must not overwrite a subsequently successful operation. Manual retry uses original job ID. |
| Partially created resources | Keep registry non-Active; record and reconcile. No automatic destructive rollback. Preserve restricted default permissions; if broad access is discovered, contain it and alert Technology. |
| Leader disabled or invalid during execution | Stop/mark NeedsReview; Global Admin corrects approved request. |

Azure Storage Queues are at-least-once; the worker must not claim exactly-once execution. Provisioning across Entra, SharePoint and Storage is not a transaction. Use compensating/reconciliation procedures rather than pretend atomicity. Configure supported queue message encoding consistently: either Base64-encode SDK JSON messages with default binding encoding, or explicitly configure `messageEncoding: none` on a compatible extension and send raw JSON. Verify sender/trigger/poison compatibility in DEV. Set retry/dequeue limits and visibility timeout explicitly; include operation locking and safe reconciliation independent of host retry behaviour.

## 9. Audit, monitoring and operations

`SystemAuditLog` stores application events (event ID, UTC timestamp, user object ID or service actor, action, team/resource ID, correlation/operation ID, outcome, redacted change summary). Record team creation/disable, membership changes, template create/edit/archive/restore and privileged retries. Protect the audit list against normal user writes/deletes; audit is not claimed to be immutable against tenant/site administrators. For high-risk mutations, persist an audit intent before action and reconcile the outcome if final audit write fails; never silently report an unaudited change as fully successful. Direct Entra/SharePoint changes are reflected through native logs and drift checks, not magically copied to this audit list.

Application Insights records operational diagnostics, duration, step outcome, retries, correlation IDs and redacted errors. Alert on poison messages, stale jobs, permission failures and ACL drift. No access tokens, full template bodies, customer email contents, secrets or directory dumps in telemetry. Follow platform retention, data residency and privacy policies. Directory search must return only necessary employee details.

Operational runbook covers deployment, permission grants/revocation, stalled-job investigation, role drift, safe requeue, resource recovery, team disable/ACL removal, template version recovery, identity recreation/regrant, rollback, and incident containment. System-assigned MI recreation can change its principal ID; deployment must detect and coordinate reauthorisation rather than silently falling back to stored keys.

## 10. Implementation organisation

Logical layout only; Codex must inspect both existing repositories and follow actual platform conventions. Keep the working add-in project independently buildable. No forced monorepo, framework migration or modifications to unrelated apps.

```text
outlook-addin/                 # existing working project
  manifest.xml
  src/{taskpane,office,auth,api,components}/
management-app/               # platform-conventional application frontend
functions/                    # this app's dedicated Function App
  src/{http,workers,services,repositories,providers,provisioning}/
  schemas/{team-registry,email-templates,audit-log,permissions}/
shared/                        # contract/domain sources or shared package as appropriate
infrastructure/               # existing platform IaC pattern
tests/                        # placed according to actual project conventions
docs/{architecture,permissions,runbook,deployment,user-guide}/
```

Use tests at service/policy boundaries, contract tests for both clients, and integration tests in a restricted DEV environment. Document all assumptions and permission blockers. Follow `IMPLEMENTATION_PLAN.md` for gates and handoff rules.

## 11. Validation gates and residual risks

- **G1 — Identity/ingress:** prove Classic Outlook NAA or approved fallback, correct API token validation and secure management SSO. A working static task pane is not proof of authentication.
- **G2 — Access envelope:** verify exact Graph permissions, group ownership/membership operations, Selected site grants, Graph vs SharePoint token audiences, native list ACL setup, version settings and negative access to unrelated sites. Validate whether the selected app-only SharePoint REST path works in the tenant. Security must explicitly accept directory-wide group-management capability and shared identity within the dedicated app.
- **G3 — Storage/runtime:** verify existing hosting plan supports queue/timer triggers, identity-based queue/poison access, blob lease and checkpoint writes, host storage, network policy, timeout and queue encoding. Prior Qualtrics Blob experience does not establish Queue permissions.
- **G4 — Security:** prove multi-team isolation at both API and native SharePoint boundaries; archived/version visibility limitations documented; no role escalation, arbitrary resource access, malformed HTML or stale-write overwrite.
- **G5 — Business:** test representative Account Care Classic Outlook clients in actual shared-mailbox replies, HTML/plain-text bodies, and Intellimin Activity Notes. Confirm business acceptance and deployment approval; test New Outlook/web before advertising those clients as supported.

Unverified inputs: actual Internal Apps Platform source, current add-in manifest and PoC evidence, app host type, API exposure, approved identity grants, exact SharePoint site, version retention, storage endpoints/network rules and final production rollout group. All are implementation gates rather than assumed facts. Do not invent IDs or widen permission scope to meet a milestone.

## 12. References and provenance

Internal design inputs: project owner discussions confirming multi-team functionality, three-field team creation, Entra groups, archive/version history, per-app Function App architecture, and no Logic Apps; existing PMO team provisioning workflow supplied for pattern reference only; previously reported Qualtrics Blob access pattern. No internal repository was inspected while drafting this baseline.

Official Microsoft references (verify against the actual tenant and supported client versions):

- [Outlook add-in authentication options](https://learn.microsoft.com/en-us/outlook/add-ins/authentication)
- [NAA setup and fallback](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/enable-nested-app-authentication-in-your-add-in)
- [NAA to a protected web API sample](https://learn.microsoft.com/en-us/samples/officedev/office-add-in-samples/outlook-add-in-sso-naa-identity/)
- [NAA requirement set](https://learn.microsoft.com/en-us/javascript/api/requirement-sets/common/nested-app-auth-requirement-sets)
- [Shared mailbox and delegate access](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/delegate-access)
- [Insert data into an Outlook message](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/insert-data-in-the-body)
- [Azure Static Web Apps API constraints](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-overview)
- [Azure Functions identity-based connections](https://learn.microsoft.com/en-us/azure/azure-functions/manage-connections)
- [Azure Queue trigger, retries and poison messages](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-storage-queue-trigger)
- [Queue binding settings and encoding](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-storage-queue)
- [Microsoft Graph create group](https://learn.microsoft.com/en-us/graph/api/group-post-groups?view=graph-rest-1.0)
- [Microsoft Graph permissions reference](https://learn.microsoft.com/en-us/graph/permissions-reference)
- [Check group memberships](https://learn.microsoft.com/en-us/graph/api/directoryobject-checkmembergroups?view=graph-rest-1.0)
- [Remove group membership safely](https://learn.microsoft.com/en-us/graph/api/group-delete-members?view=graph-rest-1.0)
- [Selected SharePoint permissions](https://learn.microsoft.com/en-us/graph/permissions-selected-overview)
- [SharePoint REST custom list permissions](https://learn.microsoft.com/en-us/sharepoint/dev/sp-add-ins/set-custom-permissions-on-a-list-by-using-the-rest-interface)
