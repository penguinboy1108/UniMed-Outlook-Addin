# UniMed Templates

One Outlook add-in for organisation-wide response template libraries. The existing React/TypeScript Office.js project and XML manifest are retained.

**Current stage: M2 source review; real-tenant G1 acceptance pending approval.** M1's synthetic local demo remains available. M2 adds MSAL/NAA with an optional secure Office Dialog fallback, an authenticated HTTP client and an isolated platform management app/API. Production requires approved connected configuration and cannot enable demo identities/providers. Shared template storage and team provisioning follow in M3/M4.

See [M2 authentication and manual testing](docs/m2-authentication.md), [DEV resource/permission approval checklist](docs/m2-dev-approval.md) and [M2 verification](docs/m2-review.md). No cloud resources, grants or deployments were performed.

The approved direction and delivery gates are in [ARCHITECTURE.md](ARCHITECTURE.md) and [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). Actual platform findings are in [docs/discovery.md](docs/discovery.md); the shared API behavior is in [docs/api-contract.md](docs/api-contract.md).

## Start locally

Use Node.js 24 LTS and the existing trusted Office add-in HTTPS certificate. From `C:\Repos\UniMed-Outlook-Addin`:

```powershell
npm ci
npm run dev-server
```

Keep the terminal open and open **UniMed Templates** from a reply in Outlook. The task pane uses `https://localhost:3000/taskpane.html`. It can also preview the library in a browser; inserting requires an Outlook compose item.

Continue using `npm run dev-server`, manual sideloading and the XML manifest. Do not use `npm start`, automatic Office debugging or the generated VS Code Outlook debugger for this workflow; those may attempt debugger registry changes.

## Try M1

1. Start with **All Teams**. Type into **Team** to filter the available team choices; selecting one combines with the independent **Search templates** box.
2. Search a title, optional subject, body, category or keyword. For a body-only example, choose Claims and search `reimbursement`.
3. Select a result, review it and choose **Insert Template**. Existing selected text is replaced. With no selection, the surrounding reply, signature and conversation are preserved by the selection-insertion API. Outlook may insert at the top when body focus is lost.
4. With an editable team, choose **New template** or **Edit template**. Under All Teams, creation requires an explicit editable team. Use the formatting controls or paste basic rich text, preview and save. Subject is metadata for search and is never applied to your reply.
5. **Archive** asks for confirmation; find the template under **Archived templates** and use **Restore template** to publish it again. Members cannot browse archives or use write controls.

The **Demo persona** selector is development-only and does not represent your signed-in identity or actual permissions:

| Persona | Synthetic role |
| --- | --- |
| Demo multi-team user (default) | Account Care Leader, Claims Editor, Membership Member |
| Demo global admin | All active demo teams |
| Demo editor | Account Care Editor, Claims Member |
| Demo member | Account Care Member |
| Demo no-access user | No active teams |

All people use `example.invalid` addresses. The Direct Debit wording is a template fixture, not customer correspondence. Changes remain in this task pane's memory and reset when it reloads; different Outlook panes do not yet share changes. Switching persona clears the previous user's visible library and draft. No browser persistent storage is used for templates or identity.

## Manifest and manual Outlook acceptance

M1 makes no manifest changes. The retained ID is `448a2e1c-23c7-4865-8865-c410c5bdabd2`, version `1.0.0.1`, permission `ReadWriteItem`. If the working manifest is already installed, restart the development server and reopen the pane. If a future manifest change requires reinstalling:

1. In your primary mailbox, open [the sideload dialog](https://aka.ms/olksideload), or Classic Outlook **File > Info > Manage Add-ins**.
2. Under **My add-ins > Custom add-ins**, remove only this old development add-in.
3. Use **Add a custom add-in > Add from File**, selecting `C:\Repos\UniMed-Outlook-Addin\manifest.xml`. The generated `manifest.json` is not used.
4. Restart Outlook if the previous command remains. [Microsoft notes](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/sideload-outlook-add-ins-for-testing) that manually sideloaded add-ins can take up to 24 hours to appear in Classic Outlook.

The owner has confirmed the previous PoC's personal-mailbox HTML send-to-self test, including bold text and signature. The new M1 UI still needs manual acceptance in the actual Outlook client. Use unsent test replies with distinctive existing text, signature and quoted history. Test HTML and plain text, cursor insertion and selected-text replacement, inline/pop-out replies and existing shared mailbox access. Check that the From address, subject and recipients remain unchanged. Verify Intellimin Activity Notes separately. Browser tests use mocked Office.js and are not proof of real shared mailbox compatibility.

For shared mailbox validation, install in the user's primary mailbox and use a shared mailbox they already have permission to access. Microsoft lists Classic Outlook Version 2304 (Build 16327.20248) or later for shared mailbox support, associated with Mailbox 1.13. See [Microsoft's client/server requirements](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/delegate-access); no mailbox account promotion or additional mailbox permissions are implemented here.

## Automated checks

```powershell
npm run typecheck
npm test
npm run lint
npm run build
npm run check:production
npm run build:ui
npm run test:ui
npm run validate
```

The browser suite uses a separate loopback-only HTTP server on port 3210, installed Microsoft Edge in headless mode, synthetic fixtures and mocked Office.js. It blocks external requests. It does not run the Office debugger, install certificates, authenticate or send mail. `PLAYWRIGHT_CHANNEL` can select another installed supported channel. `dist-test` is test output and is never used for sideloading. Screenshots for review are in `docs/images`.

`npm run build` is the production build. `npm run check:production` checks emitted JavaScript and source maps for fixture/provider leakage. Production excludes the mock module even when async transpilation retains a dynamic import. Runtime guards also reject production and non-loopback mock use. Connected mode uses the configuration in the M2 guide and fails closed when incomplete.

`npm run validate` contacts Microsoft's online XML manifest validation service. Webpack's bundle-size recommendations are warnings; any actual compilation/type/test failure must be resolved before review.

## Project layout and review

- `src/domain`: UUID models, team role policy, validation and safe HTML/text conversion.
- `src/api`: v1 contract, provider boundaries, pagination and environment-specific runtime.
- `src/api/mock`: synthetic registry, identities, memberships, repositories, revision/audit simulation and API-side authorisation.
- `src/taskpane/components`: team picker, search/results, safe preview and rich-text authoring.
- `src/taskpane/taskpane.ts`: current-message insertion only.
- `tests`: contract, security and Office callback tests; `tests/ui`: browser journeys.
- `docs`: discovery, contract, M1 review evidence and preserved [PoC notes](docs/poc-baseline.md).

M2's management app is in `apps/email-templates/` on the isolated platform branch `codex/email-templates-m2`, following the existing Python/FastAPI, same-origin frontend and per-app Function App conventions. Its source review and this add-in review form one change. Real NAA/Easy Auth acceptance requires DEV approval; app-only SharePoint, business Queue/Blob and provisioning remain later gates. The platform's active checkout and other apps are untouched.
