# M2 source review — 30 November 2026

**Implemented in source; G1 live identity acceptance remains pending.** No Azure/Entra/SharePoint resources, grants, live directory operations, deployments, account login or automatic email sending were performed. M3 has not started. Resource decisions are in [the DEV checklist](m2-dev-approval.md); configuration, flows and manual acceptance are in [the authentication guide](m2-authentication.md).

## Isolation and changes

- Outlook branch `codex/email-templates-m2` starts at merged M1/main `c06d1bd`. Its existing XML GUID, permissions and Office insertion adapter are unchanged. Local demo remains available; connected/production mode requires explicit approved configuration.
- Platform branch `codex/email-templates-m2` starts at `6764fe0` in its own worktree at `C:\Repos\UniMed-Outlook-Addin\artifacts\platform-m2`. Platform changes remain local for owner review: no platform push or PR. The active platform checkout, its branch, unrelated app modifications and running development server were left alone. The platform source is not copied into the public add-in repository.
- Outlook: `src/auth/` adds NAA/MSAL, secure opt-in dialog, memory token lifecycle and account-change handling; `src/api/HttpApi.ts` adds safe Bearer transport/version/correlation/If-Match with no redirect following or mutation replay. `runtime.ts`, App, Webpack and build definitions connect these while excluding production mocks. TypeScript input explicitly excludes ignored worktree artifacts. `.env.example` and the guides document public configuration only.
- Platform: `apps/email-templates/` owns FastAPI session/Bearer verification, read-only MI directory checks, per-team API policy, a local-only fixture adapter and a shared-UI management shell. Source-only scaffold enrollment updates the catalog, app choice, immutable identity keys and app-specific IDE tasks. The hosted template repository returns unavailable until M3; management authoring/membership/provisioning are deferred, not simulated as completed cloud work.
- Shared platform changes are limited to the **empty-by-default** additional frontend origin option, strict configuration and exact-union trust verification, its regression tests and documentation. Existing app source, shared auth/SharePoint libraries, identity provisioning logic, network/SCM policy and deployment approval behavior are unchanged.
- A tested, reproducible OpenAPI v1 snapshot is identical in both repositories, with LF enforced across operating systems. SHA-256: `1bd4765d51568a782c8e08f7ee936bb4a662e60901a056524a9598520b9cf208`.

## Executed validation

| Check | Actual result |
| --- | --- |
| Outlook `npm run typecheck`, `npm run lint` | Passed |
| Outlook `npm test` | 34 passed: original API/insertion checks plus configuration, token lifecycle, transport, NAA scope/cache and dialog origin/nonce tests |
| Outlook `npm run build` and `npm run check:production` | Passed with synthetic connected configuration; JavaScript/maps exclude fixture providers. Webpack reports bundle-size recommendations |
| Outlook `npm run build:dev`, `npm run build:ui` | Passed; development defaults remain usable |
| Outlook `npm run test:ui` | 10 passed in installed headless Edge: eight prior journeys plus explicit sign-in, failed/same-account renewal retaining draft and changed-account state clearing. Office APIs/auth driver are mocked |
| Outlook `npm run validate` | Microsoft's online XML service reports the manifest valid. This is not proof of NAA or shared-mailbox runtime support |
| Platform `python scripts/test.py --app email-templates --no-install` | 564 passed using Python 3.12, including root tooling/shared auth and new signed identity, direct navigation, team scope, directory failure and HTTP contract/CRUD tests |
| Platform `python scripts/test.py --platform --no-install` | 113 passed, including the compiled Bicep tests (no compiler skips) |
| App infrastructure Bicep build | Passed offline with official Bicep CLI 0.49.2; no deployment/what-if/live lookup |
| Platform `python scripts/build.py --app email-templates` | Clean frontend install, typecheck/build and copying into only this app's ignored backend/static passed |
| Management `npm run test:e2e` | 5 passed in installed headless Edge: admin shell, editor scope, Member direct navigation, account changes, synthetic review screenshot |
| Runtime dependency audit, both frontends | Zero known runtime vulnerabilities reported |
| Full add-in dependency audit | Existing development-tool tree still reports 17 findings (6 high, 11 moderate), consistent with M1. No forced unrelated tool upgrades |

Python tests emit the platform-pinned Starlette/httpx TestClient deprecation warning. Fixtures and HTTP mocks never contact a real tenant. Windows browser tests were run with permission to clean up their own local child processes after an initial cleanup restriction; the final runs exited successfully. No unrelated app process was stopped.

## Remaining gates

The platform's normal identity onboarding still consents delegated `Sites.ReadWrite.All` to owned sign-in apps. M2 does not use it and does not silently change that organizational standard. The owner must decide to accept it or request a separately reviewed per-app login profile before initializing this app. Proposed MI `User.Read.All` and `GroupMember.Read.All` are separate read-only application grants and need explicit approval.

Real tenant signatures/JWKS rotation, Easy Auth injection/expiry, CA/MFA, NAA in the actual Classic Outlook build, optional dialog behavior, live origin/preflight/network access and cross-client stable identity have **not** been validated. G1 cannot be marked passed until approved DEV resources/configuration are supplied and the manual tests are executed. Real plain-text/reply/shared-mailbox insertion and Intellimin acceptance also remain pending; the owner previously confirmed only the original personal-mailbox HTML send-to-self test.

SharePoint storage/ACLs, native version history, business Queue/Blob/poison/checkpoints, durable audit, group administration and provisioning belong to later milestones and require separate approvals. Source completion does not authorize merging or deploying either review.
