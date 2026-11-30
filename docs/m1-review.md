# M1 review record — 30 November 2026

Status: source implementation and automated validation complete; project-owner review and new-version Outlook acceptance pending. Stop here before M2, as required by `IMPLEMENTATION_PLAN.md` sections 1 and 12. No deployment, registration, cloud resources or permission changes have occurred.

## Delivered behavior

- All Teams on first load; searchable team choices plus independent case-insensitive title/subject/current-body/category/keyword search, team labels and full pagination.
- Published preview and current-item insertion with existing Office.js callback semantics, HTML/plain text and user-visible success/error messages. No subject/recipient changes, full-body replacement or sending.
- Authorised creation/editing, explicit editable target team under All Teams, basic rich text, safe paste/preview, explicit archive confirmation and restricted archive/restore.
- UUID domain models and provider/API boundaries, separate stable business IDs/storage metadata, per-team effective roles, data-driven synthetic registry, five fixture personas, inactive and inaccessible teams.
- Authoritative mock API checks, optimistic version checks, retained stale draft and explicit discard/reload, in-memory revision/audit records. No template bodies in audit records.
- Production mock-module exclusion including source maps; runtime rejection of production or non-loopback mock use; no persistent browser identity/template storage. Production deliberately reports authentication/service not configured until M2.

## Automated evidence

Executed locally using Node 24.21.0 and the installed headless Microsoft Edge. These are actual results, not tenant/integration claims.

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm test` | **25 passed**, 0 failed (15 API/domain/security contracts and 10 Office insertion tests). |
| `npm run lint` | Passed. |
| `npm run build:dev` | Passed. |
| `npm run build` | Passed; three Webpack performance recommendations for polyfill/task-pane bundle sizes, no compilation errors. |
| `npm run check:production` | Passed; no mock fixture/provider leakage in emitted JavaScript or source maps. |
| `npm run build:ui` | Passed; test harness compiled only for development test builds. |
| `npm run test:ui -- --max-failures=1` | **8 passed**, 0 failed, including real editor conflict handling against the mock API. |
| `npm run validate` | Microsoft online service returned **The manifest is valid**. |
| `npm audit --omit=dev --json` | 0 known runtime dependency vulnerabilities in the queried registry result. |

The full dependency audit still reports 17 inherited development/toolchain findings (6 high, 11 moderate), involving the generator's Office tooling, MSAL Node/ZIP tooling and lint dependencies. The affected representative versions match the preserved PoC baseline; the newly added DOMPurify, jsdom and Playwright are not named in that report. This is **not** a clean full dependency audit. Some proposed fixes require major Office CLI/lint upgrades; they were not forced into M1. Review and update the toolchain before production delivery, retaining the manual/dev-server workflow. No `npm audit fix --force` was run.

## Acceptance map

| Plan case | Evidence |
| --- | --- |
| UI-01 All Teams / authorised active teams | Contract test plus browser initial-load/result-count test. |
| UI-02 Searchable team choices independent of text search | Browser team input filters choices while preserving the separate text query. |
| UI-03 Selected team plus body-only search | Claims + `REIMBURSEMENT` browser test and API contract. |
| UI-04 Case, subject and other searchable fields | Case-insensitive body browser test; subject/category/keyword contracts. |
| UI-05 Editor in A / Member in B | Browser hides write controls in B; API rejects create/update/archive/restore/history there. |
| UI-06 Explicit team under All Teams | Browser empty-team save shows actionable validation, then explicit selection saves successfully. |
| UI-07 Archive / restore | Browser confirms archive, hides published result, prohibits archived insertion and restores it; API versions/audit assertions. |
| UI-08 Concurrent edit | Concurrent API writes allow one winner; stale editor browser harness retains its draft, disables save until explicit reload and then saves a fresh version. |
| UI-09 HTML / text insertion | Ten callback tests plus browser mock insertion, retained signature/thread sentinels, repeat-click prevention and Office error/retry. Real Outlook remains separately pending. |
| UI-10 No-team user / member restrictions | Empty/denied browser state, prior-user data cleared on persona change, member archive/history/write denial contracts. |
| UI-11 Another configured team | Registry fixture addition appears in authorised team results with no UI/routing changes. |

Additional checks cover unsafe HTML and tracking media, stale BodyText after a direct repository edit, multiple pages/repeated cursors, disabled users, revoked memberships, forged browser role objects, non-Active teams and production/non-loopback mock rejection. The narrow-pane browser case uses 320 pixels, keyboard team selection and verifies no horizontal overflow. All browser requests outside loopback are blocked, with Office.js explicitly mocked.

## Screenshots

Generated from the actual M1 browser tests with synthetic data:

- [Library and preview](images/m1-library.png)
- [Template editor](images/m1-editor.png)

## Manual evidence and limitations

The owner confirmed the prior PoC's personal-mailbox HTML send-to-self test, with bold text and signature. That is retained as baseline evidence. The new M1 UI has not been manually accepted in actual Classic Outlook yet. Shared-mailbox replies, existing conversation preservation in actual replies, plain text, inline/pop-out modes, Intellimin Activity Notes, New Outlook and Outlook on the web remain unverified. Do not label those as passed based on mocked Office calls or the earlier received-message screenshot.

Start `npm run dev-server`, reopen the installed pane and exercise the checklist in README. M1 did not alter `manifest.xml`, so an already-installed current manifest does not need reinstalling for task-pane code alone. If Outlook retains an old pane, reopen it after restarting the development server. Do not use automatic Office debugging or modify the registry.

M1 is not connected to a real tenant. Template changes, audit and revisions are per-pane memory; other users/panes do not share them, and reload resets fixtures. Real authentication, SharePoint history/ACLs, directory authorisation, the management site, provisioning and operations require later milestones. No app administrator or real employee permissions are inferred from the demo selector.

## Changed source areas

| Area | Files / purpose |
| --- | --- |
| Approved baseline | `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md` copied as supplied. |
| Domain | `src/domain/models.ts`, `errors.ts`, `policy.ts`, `content.ts`. |
| Contract/runtime | `src/api/contracts.ts`, `pagination.ts`, `runtime.ts`, `src/build.d.ts`. |
| Mock service/providers | `src/api/mock/fixtures.ts`, `providers.ts`, `MockApi.ts`, `runtime.ts`. |
| UI | Updated `App.tsx`; added `TemplateLibrary.tsx`, `TeamPicker.tsx`, `TemplateEditor.tsx`, `SafePreview.tsx`. |
| Office/bootstrap | Updated `src/taskpane/taskpane.ts` for a selected sanitized template and `index.tsx` for browser preview; original APIs retained. |
| Build/dependencies | `webpack.config.js`, `package.json`, `package-lock.json`, `tsconfig.json`, `playwright.config.cjs`, `scripts/check-production.cjs`. |
| Tests | Updated insertion tests, added API contracts, TypeScript/DOM helper, local server/browser journeys and test-only stale-editor harness. |
| Documentation | README, discovery, API contract, this review record, baseline PoC notes and two generated screenshots. |

The XML manifest/GUID/permission, generated VS Code configuration and all unrelated platform apps remain unchanged. Baseline `main` contains the existing PoC; the new implementation is isolated on `codex/email-templates-m1` for PR review.

## Decisions needed before M2

1. Review M1 UX and actual Outlook acceptance. Continue only after the owner approves the next milestone.
2. Use the platform's existing Python/FastAPI scaffold for the dedicated business API; keep the add-in independently buildable. This follows the architecture's actual-platform precedence.
3. Resolve NAA/custom API token ingress, asset hosting and exact-origin controls without weakening Easy Auth or existing network policy.
4. Review this application's app-only SharePoint provider as a deliberate app-specific design, alongside the platform's delegated SharePoint standard; do not change existing apps or silently fall back between identities.
5. Real DEV resources/grants and permission feasibility remain approved administrative work in M2/M3. No cloud approval is needed to review or test the local M1 demo.
