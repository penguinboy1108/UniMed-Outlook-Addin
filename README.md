# UniMed Templates — Outlook proof of concept

This standalone React/TypeScript Office.js add-in inserts one bundled email response template into the current message in compose mode. It reuses the existing Yeoman project and XML manifest. Internal Apps Platform is not needed for this PoC.

## Run locally

From `C:\Repos\UniMed-Outlook-Addin`, run:

```powershell
npm run dev-server
```

Keep this terminal open. The existing trusted HTTPS development certificate is used at `https://localhost:3000/taskpane.html`. Opening that page in a browser can preview the interface; inserting a template requires Outlook.

Continue using `npm run dev-server`. Do not use `npm start`, the automatic Office debugging commands, or the generated VS Code Outlook debug launch configuration for this PoC; those can attempt to change debugger registry settings.

The production build also retains localhost URLs by default. `ADDIN_BASE_URL` is an optional build-time override for a future hosted HTTPS location; no hosting has been provisioned. Use the root `manifest.xml` for local sideloading. The generated `manifest.json` is not used by this implementation.

## Reinstall the manifest manually

The add-in keeps its original ID, `448a2e1c-23c7-4865-8865-c410c5bdabd2`, and its manifest version is now `1.0.0.1`. Reinstall after changing the manifest so Outlook reloads its name and ribbon commands.

1. Start the development server using the command above.
2. While signed in to your own primary mailbox, open [the Outlook add-in sideload dialog](https://aka.ms/olksideload). Classic Outlook also provides **File > Info > Manage Add-ins**.
3. Under **My add-ins > Custom add-ins**, remove the previous development add-in with this ID, which may still appear as **UniMed-Outlook-Addin**. Remove only that development add-in.
4. Choose **Add a custom add-in > Add from File**, and select `C:\Repos\UniMed-Outlook-Addin\manifest.xml`. Accept the installation prompt if your organisation permits custom add-ins.
5. Close existing reply windows and restart Classic Outlook if the old command remains. Microsoft notes that manually sideloaded add-ins can take up to 24 hours to appear in Classic Outlook.
6. Open an email and choose **Reply**. On the compose ribbon, open **UniMed Templates**. Depending on ribbon layout, it may appear under **Apps** or an overflow menu. The read-only message view has no template command.

These steps follow [Microsoft's manual sideload instructions](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/sideload-outlook-add-ins-for-testing). They do not require registry changes.

## Insertion behavior

- Place the cursor in the reply body, then click **Insert Template** in the task pane.
- The add-in calls `body.getTypeAsync`, then `body.setSelectedDataAsync` with the matching HTML or text coercion type. HTML preserves the emphasized wording; plain text has paragraph breaks and no HTML tags.
- With no selection, insertion preserves the surrounding body, signature, and quoted conversation. If Outlook has no active body cursor, its API inserts at the top. Selected text is intentionally replaced.
- The button is disabled while insertion is pending. Success appears only after Office confirms completion. Format detection and insertion errors appear in the task pane with the Office error code when available; retry is manual.
- Only the current compose item's body is modified. There is no sending, mailbox enumeration, authentication, Graph, Azure, SharePoint, or Internal Apps Platform integration.

See [Microsoft's body insertion guidance](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/insert-data-in-the-body) for cursor and selection behavior.

## Classic Outlook and shared mailbox requirements

The manifest uses only `ReadWriteItem`. The Mailbox 1.3 command configuration provides a fallback for older command-capable clients. A nested VersionOverrides 1.1 configuration requires Mailbox 1.8 and sets `SupportsSharedFolders` to `true`; this does not grant extra mailbox permissions.

For shared mailbox validation, use Classic Outlook for Windows **Version 2304 (Build 16327.20248) or later**, with Mailbox 1.13 support. Shared folder/delegate support starts at Mailbox 1.8. Client and Exchange server support must both be checked against [Microsoft's shared mailbox requirements](https://learn.microsoft.com/en-us/office/dev/add-ins/outlook/delegate-access).

Install the add-in in each tester's **primary mailbox**, then reply from a shared mailbox they already have permission to use. Use the existing automapped or manually added shared mailbox in their Outlook profile. Do not sign directly into the shared mailbox with its password. This PoC needs no shared-property lookup or additional mailbox permissions.

## Manual acceptance checklist

Use a test draft containing a distinctive existing sentence, a signature, and quoted original correspondence. Leave the drafts unsent. Run the following in both the primary mailbox and a shared mailbox, including inline and popped-out replies where available.

| Check | Expected result |
| --- | --- |
| HTML reply, no selection | Template is inserted; emphasized wording is bold. Existing sentence, signature, and original thread remain. |
| Plain-text reply, no selection | Readable template with paragraph breaks; no literal HTML or Markdown. Existing content remains. |
| Cursor between existing paragraphs | Template is inserted at Outlook's retained cursor position. If Outlook loses body focus, check its documented top-of-body fallback. |
| Select a disposable phrase | Only that selection is replaced. Surrounding content remains. |
| No body cursor established | Template appears at the top; signature and original conversation remain below. |
| Shared mailbox reply | Command opens, insertion succeeds, the existing From address remains unchanged, and no sign-in is requested. |
| Rapid double click | Only one insertion occurs while the operation is pending. |
| Office reports a failure | An error appears instead of success; the button becomes available for manual retry. Mocked failures are covered by the automated tests. |

Record the Outlook version/build, Exchange environment, primary/shared mailbox, inline/pop-out mode, HTML/text format, and pass/fail for each case. Automated checks do not establish acceptance in a real Classic Outlook or shared mailbox session.

## Validation

```powershell
npm run typecheck
npm test
npm run lint
npm run build
npm run build:dev
npm run validate
```

`npm run validate` submits the XML manifest to Microsoft's validation service and requires network access. Production Webpack may report size recommendations for the generator's compatibility polyfills; these are warnings, not compilation failures.

The ten automated tests cover HTML/text output, waiting for the insertion callback, format/insertion errors, synchronous exceptions, unsupported formats, and missing or non-message compose contexts. They mock Office.js and never access a mailbox.

## Source changes

| File | Change |
| --- | --- |
| `manifest.xml` | UniMed identity, compose-only command, original GUID, version increment, shared-folder support, and fallback command resources. |
| `src/taskpane/components/App.tsx` | Template preview, insertion button, pending state, and success/error messages. |
| `src/taskpane/templates.ts` | Bundled template in HTML and plain text. |
| `src/taskpane/taskpane.ts` | Format detection and insertion with asynchronous error propagation. |
| `src/taskpane/index.tsx` | UniMed title and consistent provider/title during development refresh. |
| `src/taskpane/taskpane.html` | UniMed browser title. |
| `src/commands/commands.ts` | Remove the unused generated sample action. |
| `src/commands/commands.html` | Remove a stray diff marker before the HTML document. |
| `webpack.config.js` | Keep PoC build URLs local by default. |
| `package.json` | Add type-check and test commands; no dependencies added. |
| `tests/template-insertion.test.cjs` | Behavioral tests using mocked Office callbacks. |
| `README.md` | Local run, reinstallation, shared mailbox requirements, and acceptance instructions. |
