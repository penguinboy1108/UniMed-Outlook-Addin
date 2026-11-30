# M0 discovery — 30 November 2026

## Source and working baseline

- Add-in: `C:\Repos\UniMed-Outlook-Addin`, existing Yeoman React 18 / TypeScript / Fluent UI / Webpack project. It had no Git metadata. With the owner's new repository, the working PoC was preserved in local baseline commit `8b71c70` on `main`; M1 uses `codex/email-templates-m1`.
- Remote: `https://github.com/penguinboy1108/UniMed-Outlook-Addin`. The repository was empty when inspected. Only this add-in and its project documentation belong here; platform source is not copied into it.
- Platform: `C:\Repos\UniMed-Internal-App-Platform`. Its active `feature/intermediaries-register-p0-increment-a` checkout contains unrelated uncommitted work. Those files were preserved. After fetching origin, an isolated worktree was created at `.worktrees/email-template-management`, branch `codex/email-template-management`, based on `origin/main` commit `6764fe0773bdf25a9b4730854884198c5147d967`. No platform business files were modified for M1.
- The platform checkout's untracked cognition index was only 317 bytes, with no available cognition service/configuration. The isolated remote worktree has no usable complete index. Discovery therefore uses direct source evidence, without a claim of complete repository cognition.

Before M1 changes, `npm run typecheck`, all 10 insertion tests, `npm run lint`, production build and Microsoft's online `npm run validate` passed. Webpack reported three performance recommendations for compatibility polyfills. The XML ID is `448a2e1c-23c7-4865-8865-c410c5bdabd2`, version `1.0.0.1`, permission `ReadWriteItem`. The Mailbox 1.3 command fallback and nested 1.8 shared-folder opt-in remain intact.

The owner confirmed personal-mailbox HTML insertion and sending to self. Their received-mail screenshot shows the emphasized wording and signature. It does **not** establish shared-mailbox operation, preservation of an existing conversation, plain-text/inline/pop-out behavior or Intellimin compatibility. Those remain manual acceptance cases.

## Platform evidence and reuse

All paths below are relative to the isolated platform checkout at the revision above.

| Concern | Actual evidence | Consequence for this project |
| --- | --- | --- |
| Per-app architecture | `templates/function-app/infrastructure/main.bicep` invokes the shared `infrastructure/main.bicep` and exports the app's own identity and storage outputs. | Dedicated business Function App fits ADR-003/004; no shared giant API is required. |
| Runtime | `infrastructure/main.bicep` declares Linux Flex Consumption `FC1`, Python 3.12. The template uses `func.AsgiFunctionApp` with FastAPI in `backend/function_app.py` and `backend/api/main.py`. | Keep Python/FastAPI for M2 backend work. The architecture's TypeScript backend suggestion is conditional, not a reason to migrate the platform. |
| Hosting and ingress | The FastAPI app serves its built frontend from `backend/static`; app routes use the same origin. `host.json` has an empty HTTP route prefix. | The actual platform is not a SWA-linked API. SWA's 45-second route limit is not an established limit of this deployment; worker design still remains asynchronous. |
| Trusted identity | `packages/python/unimed_auth/src/unimed_auth/__init__.py` provides `current_user` and `EasyAuthRequestContextMiddleware`, rejects hosted local mode and checks tenant/verified principal metadata. | Reuse only behind the mandatory trusted Easy Auth ingress. This dependency is not an independent bearer-token signature/scope/client verifier. |
| Easy Auth | `infrastructure/modules/authentication.bicep` requires authentication, redirects unauthenticated calls, permits the app's audience and uses delegated Graph login scopes. | Test NAA API tokens, expected scope/client and API error behavior before claiming Outlook ingress works. Do not bypass Easy Auth or trust caller headers. |
| Origins | Shared infrastructure derives exact HTTPS origins from the app's own bound hostnames. | An independently hosted add-in needs an explicitly approved origin strategy. Do not add a wildcard. |
| SharePoint | Root `AGENTS.md`, `platform/docs/sharepoint-delegated-access.md` and `packages/python/unimed_sharepoint` explicitly use the current user's delegated Graph token, with no MI fallback. | This component cannot be reused unchanged for ADR-006 app-only access. Use a separately reviewed app-owned provider later, preserving existing apps and shared delegated behavior. |
| Service identity and storage | Runtime is system-assigned; a separate user-assigned identity is for Easy Auth. `runtime-access.bicep` grants container data access plus host metadata access. `docs/storage.md` supports shared/default or dedicated app storage. | Keep the business identity separate from Easy Auth. Business queues/poison handling and checkpoint leases require explicit roles and extension configuration; Blob access proves neither. |
| Qualtrics storage reference | `apps/qualtrics-ingest/backend/api/storage.py` uses an explicit `ManagedIdentityCredential`, constrained container and loopback-only local emulator path. | Reuse the pattern, not its container, settings, customer data or permissions. No live calls were made. |
| Directory search | The inspected `/api/workspace/users` in the Reconciler manages its own workspace roster. | It is not an Entra directory picker or reusable membership authority for this solution. Implement the approved scoped provider later. |
| Onboarding/deployment | `scripts/new-app.py`, `scripts/test.py`, `scripts/build.py`, app-owned `app.config.json`, and manual pipeline 15. | Scaffold the management app during M2, not M1. Source changes do not authorise cloud deployment. |
| Documentation | Existing platform apps can opt into `frontend/user-docs`; app guides and mocked journeys belong with their app. | Follow that system when enrolling the management app. M1's independently built add-in uses its own README and local mocked browser tests. |

## Feasibility findings and gates

There is no blocker to the isolated M1 domain/UI/mock work. Two real integration differences require M2/M3 design work: the platform uses Python rather than TypeScript, and its generic SharePoint policy is delegated while this application's approved design is app-only. Do not silently change either the application ADR or shared platform behavior.

Before M2/G1, resolve public add-in asset hosting, custom API audience/scope and approved clients, NAA support on actual Outlook builds, approved fallback, exact origins and management route restrictions. The current static SPA catch-all requires authenticated identity; ordinary staff must still be able to load the add-in independently of management access. No registration IDs or tenant configuration were invented.

Before M3/G2/G3, obtain the approved DEV site and identity, validate each Graph/SharePoint REST permission and audience, native list ACL/versioning, business queue/poison roles, extension bundle/encoding, Blob ETags/leases and actual hosting/network support. The inspected template is HTTP-only and does not prove Queue activation. Existing platform Durable Functions guidance does not change this project's explicit no-Durable v1 decision.

Official references checked during discovery: [NAA setup](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/enable-nested-app-authentication-in-your-add-in), [Queue bindings](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-storage-queue), [SWA API constraints](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-overview). These are guidance, not evidence of tenant configuration or a deployed capability.

## Actual M1 locations

| Specification | Add-in location |
| --- | --- |
| Logical models, policies, validation, sanitization | `src/domain/` |
| Versioned API/provider contracts and pagination | `src/api/contracts.ts`, `src/api/pagination.ts` |
| Loopback-only fixtures, authoritative mock checks and in-memory repositories | `src/api/mock/` |
| Production-disabled runtime selection | `src/api/runtime.ts`, Webpack build-mode definition |
| Search/team picker, preview and role-scoped authoring | `src/taskpane/components/` |
| Preserved selection insertion | `src/taskpane/taskpane.ts` |
| Unit/contract tests; local browser acceptance | `tests/`, `tests/ui/`, `playwright.config.cjs` |

M2 will add `apps/email-templates/` using the platform scaffold only after review. No app catalog, shared identity registry, infrastructure or unrelated app has been changed in M1.
