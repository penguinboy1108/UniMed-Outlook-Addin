# UniMed Email Template Management — Implementation Plan

**Version:** 1.0  
**Date:** 30 November 2026  
**Status:** Approved architecture; implementation pending except for the reported Outlook PoC  
**Companion specification:** `ARCHITECTURE.md`

## 1. Instructions for the coding agent

Treat `ARCHITECTURE.md` as the architectural source of truth. Read both documents before modifying code. The project owner has approved the direction; this is not a request to redesign the solution.

- Inspect the existing Outlook add-in at `C:\Repos\UniMed-Outlook-Addin` and the actual Internal Apps Platform repository. The latter's path, project layout, runtime, app scaffold, deployment and access conventions must be discovered, not guessed. Review applicable `AGENTS.md`, README, existing sample apps and infrastructure templates. Use existing conventions over illustrative directory or resource names.
- The Outlook PoC is reported to work. Preserve its existing add-in GUID, working XML manifest, Office.js insertion behaviour and local/manual sideload workflow. Confirm the baseline before changes. Do not replace the project with a new generator scaffold.
- Implement one organisation-wide add-in and one management mini-app; both use one dedicated business Function App and common API contract. Do not attach this app's elevated permissions to the common platform Function App.
- No Logic Apps, Power Automate, Durable Functions, SQL database, AI, new general platform, actual Microsoft Teams teams or automatic email sending.
- Do not create production Azure/Entra/SharePoint resources, assign admin consent, alter tenant policies, modify registry settings or use privileged credentials without explicit approval. Infrastructure code, DEV mocks and documented permission requests are allowed; actual DEV resource provisioning also requires an approved environment and authorisation.
- Work in small, reviewable PRs. Run checks before requesting review. Stop at the stated gates, report blockers, and obtain project-owner approval to move to the next milestone. Do not automatically merge a PR, deploy, broaden permissions or begin a later milestone because an earlier build passed.
- Record every assumption, design deviation and unresolved question. If an implementation contradicts an ADR, propose a documented change rather than silently changing the architecture.

## 2. Delivery map

| Milestone | Deliverable | Status at handoff | Exit gate |
|---|---|---|---|
| M0 | Existing Outlook PoC and baseline preservation | Reported complete; evidence to inspect | Baseline build/manifest and working insertion confirmed |
| M1 | Configuration-driven domain, add-in UX and mock API | Not started | Multi-team UI and role/CRUD/search contract tests pass |
| M2 | Platform integration and real authentication | Not started | G1: both clients authenticate securely to the same dedicated API |
| M3 | Entra/SharePoint/Storage integration | Not started | G2/G3: approved identity, ACL, repository and Queue/Blob capability proven |
| M4 | Automated team provisioning | Not started | Three-field creation completes verified DEV team; retry/recovery tests pass |
| M5 | Management, membership, audit and security | Not started | G4: negative authorisation and operational tests pass |
| M6 | Account Care pilot and deployment | Not started | G5: actual Classic Outlook/Intellimin business acceptance and Security approval |
| M7 | Additional team rollout | Not started | Second team onboards without code changes or redeployment |

Start early, bounded M2/M3 feasibility checks during M1 where access allows. Do not defer authentication and permission risk until the entire UI is complete. A spike may produce a design note or DEV-only test, but it must not bypass the milestone approvals.

## 3. M0 — Baseline and platform discovery

### Tasks

1. Inspect the existing add-in manifest, package scripts, runtime, Office.js adapter, existing PoC templates and tests. Identify supported compose surfaces and shared-mailbox requirements. Record current Git status; preserve unrelated changes and don't overwrite local user modifications.
2. Run existing dependency/build/typecheck/test/manifest validation commands (e.g. `npm run build`, `npm run validate`, if actually present). Record actual outputs; no fabricated passes. Use `npm run dev-server` and manual sideload if required; no registry changes or automatic Office debugging if blocked by policy.
3. Inspect the Internal Apps Platform's mini-app scaffold, Function App provisioning, IaC, SSO/Easy Auth integration, API exposure, role-based access, shared libraries, app settings, CI/CD, logging, storage and user directory helpers. Establish how an external Outlook client can call the dedicated app API securely. Review an existing independently hosted app as reference, including the Qualtrics storage integration if the project is available and authorised.
4. Produce `docs/discovery.md`: actual repositories and module paths; existing working baseline; platform conventions and reusable components; hosting plan, Functions runtime, storage and API ingress; proposed integration locations; blockers and required administrative changes. Do not treat a prior Blob success as proof of Queue access.

### Exit criteria

- PoC source and manifest understood; current behaviour and known limitations recorded.
- Platform per-app Function App pattern confirmed against actual code/configuration (or missing access explicitly reported).
- Agreed ADRs mapped to real implementation locations; no unrelated platform changes.

## 4. M1 — Configuration-driven Outlook add-in

### Build

- Define domain and validation types: `Team`, `TeamConfiguration`, `Template`, `TemplateStatus`, `TeamRole`, `UserContext`, `Membership`, `ProvisioningOperation`, `ProvisioningStep`, `AuditEvent`. Use UUID logical IDs, immutable team keys, `tid/oid` user identity, and separate SharePoint storage IDs.
- Implement typed API contracts and providers (`Auth`, `Authorisation`, `Directory`, `TeamRepository`, `TemplateRepository`, `Membership`, `Provisioning`, `Audit`). Keep UI free from hard-coded production team/group/list IDs. Mock data and mock authorisation explicitly development/test-only.
- Refactor existing task pane to default `All Teams`, searchable team combobox, separate search input for title/subject/plain-text body/category/keywords, combined filters, team labels, preview and insert. Include loading/error/empty states and keyboard accessibility in the narrow pane.
- Add authorised create/edit/archive/restore, safe rich-text editing, explicit team selection under All Teams for creation, archived view, validation, and stale-version feedback. Retain working insertion; do not replace the entire message, change subject or auto-send. Test HTML and plain text. Do not read customer messages for template search.
- Implement development fixtures: one Global Admin, one multi-team Leader/Editor/Member user, one Editor, one Member, one unauthorised user and an inactive team; published/archived templates including content-only matches. These are synthetic, not actual employee permissions. If using the supplied sample text, label it a template fixture; never use real customer correspondence.
- Implement mock API authorisation as well as UI checks. Ensure production build cannot enable mock identity or mock providers.

### Acceptance tests

| ID | Scenario | Expected |
|---|---|---|
| UI-01 | First load with multiple teams | All Teams selected; only accessible active teams/results visible |
| UI-02 | Type in team combobox | Team choices filter independently of template text search |
| UI-03 | Select Claims, search body-only word | Only matching Claims templates displayed |
| UI-04 | Search case variation / optional subject | Case-insensitive matches; body-only match finds correct template |
| UI-05 | User Editor in A, Member in B | Write controls only in A; mock API rejects write in B |
| UI-06 | New template under All Teams | Explicit editable team selection required |
| UI-07 | Archive then restore | Excluded from default published search; authorised restore works |
| UI-08 | Edit concurrently | Conflict detected; no silent overwrite |
| UI-09 | Insert HTML/plain text | Existing working Office.js behaviour preserved; signatures/thread unaffected outside selection |
| UI-10 | Unauthorised / no-team user | No business data; meaningful empty/denied state |
| UI-11 | Add mock team via registry fixture | New team appears without UI changes |

Exit: all available build, typecheck, lint, contract/unit and manifest checks pass; manual Outlook tests recorded; no cloud resources or permissions needed for M1. Submit PR with screenshots/test evidence and updated docs. Any deferred compatibility tests must be labelled deferred.

## 5. M2 — Internal Apps Platform and authentication

### Build

- Register/scaffold management mini-app using existing platform conventions, with one dedicated business Function App. Keep add-in frontend independent. Establish shared API contract/version, environment configuration and deployment pattern. Do not reorganise unrelated projects.
- Create management app route shell: Teams, Team Details, Templates, Archives/History, Provisioning, Audit. Use mock data initially where real integration is pending; enforce server-side route/API access when live.
- Reuse approved platform SSO/Easy Auth for management. Implement Outlook NAA using MSAL.js and correct custom API scope; use supported runtime detection and approved Office Dialog fallback when needed. Validate a real signed-in employee via `GET /me` without Microsoft Graph mail permissions.
- Set trusted authentication ingress and token validation for both clients. Document how linked SWA API and external Outlook access coexist; if a direct authenticated API ingress is required, implement only the approved design. No client keys or trust of arbitrary principal headers. Apply single-tenant restriction, explicit origins, scope/audience/issuer checks and session/account-change handling.
- Implement uniform error and correlation handling, auth interfaces and environment guards. Reserve no privileges for normal member routes.

### G1 — Identity/ingress gate

- Actual target Classic Outlook build supports NAA or tested approved fallback. Validate conditional access and user sign-in; no reliance on obsolete Exchange Online tokens.
- Both frontends authenticate as the same stable user identity and call the same business API. Invalid, expired, wrong-tenant, wrong-audience and missing-scope tokens rejected; caller-supplied fake platform headers cannot bypass validation.
- Ordinary Member cannot access Management App management routes or data, but can use authorised Outlook template routes. Test direct navigation, not only hidden links. Admin/editor/leader access is team-scoped.
- Confirm approved hosting URL and add-in manifest environment/deployment strategy. No production deployment yet.

Exit: record app registration settings (no secrets), required consents, authentication flow diagrams and actual test outputs. If the current platform cannot support the proposed API ingress, raise a design blocker; do not weaken authentication.

## 6. M3 — Microsoft 365 and Azure Storage integration

### Administrative prerequisites (approval required)

| Request | Owner / evidence |
|---|---|
| Restricted DEV SharePoint site, central registry and audit lists, approved version/retention and permission level | Technology / SharePoint governance; site and actual list IDs |
| Dedicated Function App system-assigned identity | Platform administrator; service principal ID and hosting plan |
| Candidate Graph application grants `Group.Create`, `GroupMember.ReadWrite.All`, `User.Read.All` | Entra/Security; approve directory-wide residual risk and exact roles after spike |
| Graph and SharePoint REST `Sites.Selected` and explicit site grant as needed | SharePoint/Entra admin; test endpoint compatibility and negative access to unrelated sites |
| Application GlobalAdmins group and governance owner(s) | Technology; approved object IDs; no self-service GlobalAdmin changes |
| Business queue, poison queue, checkpoint container and scoped data-role grants | Azure admin; confirmed identity-based connections, network access and host storage configuration |
| Outlook NAA/API registrations and delegated scopes | Entra admin; G1 evidence and approved clients/origins |

No permission should be granted just because it is listed. Use the minimum demonstrated grants. If an endpoint requires broader permission, record the exact call, current grant, error, proposed narrower alternatives and security impact; request approval, not automatic escalation. The group's app role and native site grants are different mechanisms. Platform and other app identities remain unchanged.

### Build

- Implement Entra group membership resolver, direct internal-user policy, role precedence, authoritative backend RBAC, bounded read cache and revalidation of sensitive writes. Validate account status and team mapping. Restrict membership mutations to registry IDs and allowed role groups. Use `$ref` for deletion, no user deletion operations.
- Implement directory picker (active internal users, minimal fields, pagination, rate limit). Reuse existing directory helper only if compatible and appropriately scoped.
- Implement Graph/SharePoint adapters and list repositories. Use approved dev lists to prove native permissions, unique logical ID mapping, versioning, rich-text round trip, paging, ETag conflicts and archive/restore. Search current body even after a direct SharePoint edit. Use actual site/list IDs from configuration/registry; reject arbitrary resource parameters.
- Implement Storage SDK and identity-based trigger connections. Explicitly choose queue message encoding matching sender/receiver, verify poison queue processing, bounded lock renewal and checkpoint persistence. Keep Functions host storage configuration separate from business storage.
- Implement app-only data calls and server-authorised template operations. Protect registry and audit lists. Use a custom list permission level or formally approved equivalent that prevents normal editor hard deletion and ACL changes.

### G2/G3 — Permission and storage gates

| Test | Required result |
|---|---|
| App MI Graph group create with governance owner | Creates supported security group with intended owner; no broad fallback grant |
| Direct user role lookup/add/remove | Correct role; removal is only relationship; unrelated group inaccessible through API |
| Selected SharePoint access | CRUD, list schema/versioning and native ACL operations proven on designated DEV site; unrelated site denied |
| Native list ACL | Real test users show correct read/edit/no-access behaviour; no inherited broad access or hard deletion by Editor |
| API RBAC | Same expected team access using MI; no direct user permission assumed to be enforced automatically |
| Queue send / worker / poison | Same dedicated MI, encoding correct, retries/poison observed; no secret exposed |
| Blob checkpoint / lease / conditional write | Concurrent reservation and lock tests pass; state persisted across restart |
| Host/runtime | Queue/Timer triggers, host storage, network and function timeout supported on actual platform plan |

Exit: record the exact successful API calls, audiences, role assignments and least-privilege matrix; obtain approval for the residual permissions before M4. If a DEV resource cannot be provisioned due to access restrictions, leave the provider mocked or disabled and clearly flag integration as incomplete.

## 7. M4 — Automated team provisioning

Implement the following within the existing dedicated business Function App, not a separate workflow system:

1. `POST /teams`: validate Global Admin, team name, directory-picked active leader, optional description; reserve unique team key, persist durable operation/dispatch intent, enqueue; return 202. Apply idempotency key and payload consistency.
2. `Queue-triggered provisioningWorker`: load canonical job state, distributed team lock, resume and verify each step. Implement version-controlled schema and role assignment provisioning in the order defined in ARCHITECTURE.md. Persist correlation markers before resource creation, IDs immediately after confirmed creation, and verified checkpoints. No blind create retry after ambiguous response.
3. `Timer-triggered reconciliationWorker`: recover pending dispatches, inconsistent registry/job states and stalled work; do not requeue terminal or unsafe states. Handle lease expiry safely and bound retries.
4. `poisonQueueWorker`: correlate failure and notify operations; do not overwrite newer successful state. Support controlled retry from original operation ID.
5. `GET /provisioning/{id}` and `POST /provisioning/{id}/retry`: Global Admin-only, safe status, retry classification, redacted errors, concurrency safeguards. Management UI shows pending/running/active/needs review and per-step progress; no claim of success until verification.
6. Provisioning audit intent/outcome and correlation IDs. No automatic emails or destructive rollback. Site access is restricted before any template items can be created; failed team remains unavailable.

### Provisioning test matrix

| ID | Injected condition | Expected result |
|---|---|---|
| P-01 | Valid name + leader + optional description | One active team, three correct groups, one list, schema, versioning, ACL and leader verified |
| P-02 | Duplicate click / concurrent team name | Same idempotent result or conflict; no duplicate group/list creation |
| P-03 | Queue delivery repeated / two workers | Only one active lease; replay safely rechecks state |
| P-04 | Successful external creation but lost response | Reconcile attributable resource or NeedsReview; no blind duplicate or name-only reuse |
| P-05 | Queue dispatch fails after durable acceptance | Reconciliation dispatches pending record |
| P-06 | Worker crashes mid-run | Checkpoint resume; no re-creation of verified resources |
| P-07 | Graph 429 / transient 5xx | Bounded backoff, respect Retry-After, retry/recover safely |
| P-08 | SharePoint permission configuration 403 | Safe failure, team non-Active, no permission escalation; retry after approved remediation |
| P-09 | Poison queue after retry exhaustion | Failure/audit/alert recorded; safe manual retry of original job |
| P-10 | Old poison message after later success | Successful job state remains intact |
| P-11 | Initiating admin loses access before worker starts | Pause for authorised review; no unauthorised new job |
| P-12 | Invalid/disabled leader or unexpected existing group | Reject/pause; no uncertain resource attachment |
| P-13 | Registry activation write interrupted | Reconcile and verify before success is exposed |
| P-14 | Team rename | Display name changes; immutable IDs and routing remain correct |

Exit: demonstrate team creation from exactly three fields in DEV (only name/leader required). Verify groups, list fields/versioning, actual ACLs and first leader with evidence. Record expected vs observed state for each test; no actual production changes.

## 8. M5 — Management features, governance and security

### Management features

- Implement Teams overview and details; Global Admin creates/renames/disables teams, assigns/replaces leaders, manages members/editors/templates and retries jobs. Do not permit normal team hard delete.
- Leader manages own team Members and Editors, templates, categories and relevant audit. Editor manages own authorised templates and history, never team membership. Ordinary members use Outlook only. Support per-role membership add/remove and explicit replacement; keep last-leader safeguard and verify partial multi-call outcomes.
- Share template CRUD, archive/restore, safe HTML and ETag controls between both frontends. Provide management version-history view and documented approved recovery path. Do not grant hard delete rights. Restore of historic content, if implemented, creates a new current version.
- Add scoped audit view, operational telemetry, alerts, permission drift report, and documentation. Native Entra/SharePoint direct edits remain governed by their own audit records. Do not claim app audit or business status replaces native ACL.
- Implement DEV/PROD configuration guardrails, environment-specific identity/IDs and secret-free frontend builds. Add runbook and deployment documentation.

### G4 — Mandatory security and reliability test matrix

| ID | Negative / edge scenario | Expected |
|---|---|---|
| S-01 | Member calls template POST/PATCH/archive/restore | Rejected even if UI controls manipulated |
| S-02 | Member requests archived templates or management audit | Rejected/no disclosure |
| S-03 | Leader substitutes another TeamId/ListId/GroupId | Rejected before privileged service call |
| S-04 | Editor attempts membership change | Rejected |
| S-05 | Leader attempts Leaders or GlobalAdmins membership change | Rejected |
| S-06 | Admin attempts to remove last active leader | Rejected or explicit safe replacement flow |
| S-07 | Request attempts arbitrary SharePoint URL/Graph group | Rejected; only protected registry mapping used |
| S-08 | Membership removal or disabled employee | Effective API access revoked within agreed cache/Entra propagation limits; stale privileged writes rejected |
| S-09 | Directory/authorisation dependency unavailable | Fail closed; no cached unauthorised write |
| S-10 | Nested group or guest added directly in Entra | Detected/reported under direct-user policy; no silently broadened app access |
| S-11 | Unsafe HTML/script/tracking links introduced via editor or native list | Sanitised before preview/insertion; no active content |
| S-12 | Two editors update same item | Conflict with reload/review; no overwrite |
| S-13 | BodyHtml changed directly in SharePoint | Search matches current text; native history remains available |
| S-14 | Editor attempts native list/item/version deletion | Denied under approved custom permission level |
| S-15 | App-only write audit | Actual user object ID and correlation recorded, not just MI |
| S-16 | Direct SharePoint permissions drift | Detected/report generated; manual correction per governance, no hidden broad grants |
| S-17 | Disabled team / archived template direct-list access | App hides/disallows normal use; documented native ACL/history behaviour verified |
| S-18 | Member hits management site directly | Route/API denial; Outlook authorised endpoints remain usable |
| S-19 | DEV mock flag or identity in PROD config | Startup/deployment guard fails closed |
| S-20 | Telemetry inspection | No mail bodies, full templates, tokens or credentials |

Exit: review with Technology/Security of MI permission envelope, direct SharePoint access model, native archive/version visibility, cache/revocation limits and operational controls. All critical issues resolved or explicitly approved before pilot. No claims of regulatory or security compliance without formal review.

## 9. M6 — Account Care production pilot

### Release preparation

- Review security and architecture decisions against actual deployment. Confirm production site, list schema, admin group, managed identity grants, queue, monitoring and hosting. Obtain authorised change approval and deployment owner. Ensure DEV/PROD isolation.
- Register Account Care using the verified management form, initial leader confirmed by the business, and let leader configure members/editors. Business provides or approves the real template contents; do not promote synthetic templates as live responses. Seed or create the agreed Direct Debit template only with approval.
- Deploy the add-in through the approved Microsoft 365 central deployment process to the nominated pilot users. Retain existing add-in GUID unless environment/tenant side-by-side deployment requires an approved separate ID strategy. No forced tenant-wide rollout; document rollback/removal.

### G5 — Business UAT

Use representative real Classic Outlook versions and supported shared mailbox configurations, including at least one ordinary member who did not create the original template and one authorised editor/leader. Use test messages, not live customer communications.

| ID | UAT scenario | Expected |
|---|---|---|
| UAT-01 | Ordinary employee opens Accounts reply | Add-in opens, authenticated identity resolves, Account Care templates available without management app |
| UAT-02 | All Teams and team combobox | Correct accessible teams and filters for multi-team employee |
| UAT-03 | Search by title / optional subject / body-only word | Correct templates returned |
| UAT-04 | Insert formatted template in shared-mailbox reply | Correct body inserted; original conversation, signature and unselected text preserved; subject unchanged |
| UAT-05 | Plain text, inline reply and pop-out as supported | Correct insertion or clearly supported fallback; no silent data loss |
| UAT-06 | Intellimin Activity Notes | Existing team workflow still functions with add-in installed and after template insertion |
| UAT-07 | Editor modifies template in Outlook | Another authorised user sees change after refresh; version history recorded |
| UAT-08 | Archive / restore | Disappears from normal Outlook results and returns after restore |
| UAT-09 | Leader adds/removes member/editor | Correct role and data access in app and native SharePoint after propagation |
| UAT-10 | Cross-team negative access | No leakage to staff without access; user with multiple roles sees correct controls |
| UAT-11 | New Outlook and Outlook web | Validate separately before claiming these clients supported |
| UAT-12 | Operational support | Alert, failure status and retry documented; rollback tested or rehearsed |

Exit: recorded business sign-off (Mel/authorised Account Care representative), technical/security sign-off, rollout/rollback approval, and working support runbook. If Intellimin or Classic Outlook compatibility fails, do not force users to switch; remediate and retest.

## 10. M7 — Configuration-only onboarding proof

- Select a second approved logical team with a different leader and member roster.
- Create team using the same three-field form; validate auto-created groups, list, versioning and native permissions. Add members/editors through management UI.
- Test a person with different roles in both teams, All Teams filtering, permission changes and archived content handling.
- No changes to business application source, hard-coded mappings, new deployments or manual per-team schema design should be required. Changes to authorised business configuration and automatic provisioning are expected.
- Record time/effort and support gaps; update reusable onboarding runbook. Do not expand tenant-wide without business/governance approval.

## 11. Deliverables and definition of done

For each milestone, provide:

- PR and concise summary of modified files and actual project paths; architectural decisions preserved or deviations explicitly approved.
- Automated test commands and actual results, manual evidence and a list of tests not run. No fabricated successful deployment, access or UAT.
- DEV configuration instructions, required environment variables and resource IDs as placeholders where unavailable, and an exact permissions/approval request if blocked. No secrets or tenant-specific credentials committed.
- Updated architecture/implementation status, API contract, schema definitions, permissions matrix, known limitations and next milestone recommendation.

Final repository documentation should include architecture, API contract, configuration/schema versioning, permissions and approval checklist, deployment/rollback, operations runbook, and short user guides for Member, Editor, Leader and Global Admin. Follow existing platform documentation-as-code conventions if available; don't introduce new dependencies merely to generate documentation.

The project is done when Classic Outlook users can use centrally managed authorised templates without leaving Outlook, team leaders maintain their own people and templates, application administrators create verified new teams without code changes, and both native SharePoint and application-level authorisation have passed the agreed security and recovery checks.

## 12. Initial Codex task (copy/paste)

> Read ARCHITECTURE.md and IMPLEMENTATION_PLAN.md in full. The project owner has approved this architecture. Inspect the existing `C:\Repos\UniMed-Outlook-Addin` project and the actual Internal Apps Platform repository and its instructions. Start with M0 discovery and baseline validation, then implement M1 only if there are no blocking deviations. Preserve the working Office.js functionality and add-in GUID. Use the platform's existing per-app Function App design; do not introduce Logic Apps, Durable Functions, Power Automate, databases or AI. Do not create or grant access to real resources, modify unrelated apps, automatically merge PRs or deploy. Provide the discovery findings, implementation plan mapped to actual files, code changes, real build/test outputs, known limitations and any required approval requests. Stop for review after M1 before proceeding to M2; flag identity and permission feasibility spikes early.
