# M2 authentication and hosting

M2 implements the client/server integration in source. **G1 is pending**: no tenant registrations, grants, Azure resources, deployment or real Microsoft login were performed. The independent Outlook assets and the platform management frontend call one dedicated per-app Python/FastAPI API. The actual platform serves its management frontend from the Function App; there is no linked Static Web App API.

```mermaid
flowchart LR
  Outlook[Outlook task pane] --> NAA[MSAL nested app authentication]
  Outlook -->|explicit Sign in on unsupported host| Dialog[Approved Office Dialog fallback]
  NAA -->|own API access token| Ingress[Mandatory Azure Easy Auth]
  Dialog -->|own API access token| Ingress
  Web[Platform management frontend] -->|same origin session cookie| Ingress
  Ingress --> API[Dedicated Email Templates API]
  API --> JWT[Signature, tenant, issuer, audience, scope and client validation]
  JWT --> RBAC[Enabled employee and direct Entra group membership]
  RBAC --> Routes[Per-team authorisation on every operation]
```

## Configuration

The existing `manifest.xml` remains the working localhost manifest with the same GUID and `ReadWriteItem`. Authentication does not need more mailbox permissions. NAA uses MSAL and a separately approved single-tenant SPA registration, not Exchange legacy tokens or a client secret in the add-in. The API registration is the platform app's existing web/Easy Auth registration, extended with delegated `Templates.Access` and v2 access tokens. Only approved Outlook SPA client IDs are accepted by the API. The add-in requests its own API scope; it requests no Graph mail scopes.

`.env.example` documents **public build identifiers**, not credentials. It is not automatically loaded. In the terminal that starts the development server, set:

```powershell
$env:ADDIN_MODE = 'connected'
$env:ADDIN_TENANT_ID = '<approved-tenant-guid>'
$env:ADDIN_CLIENT_ID = '<approved-outlook-spa-guid>'
$env:ADDIN_API_BASE_URL = 'https://<approved-function-host>/api/email-templates'
$env:ADDIN_API_SCOPE = 'api://<approved-api-client-guid>/Templates.Access'
$env:ADDIN_DIALOG_FALLBACK = 'false'
npm run dev-server
```

Restart the server after changing these variables. Missing/invalid connected configuration shows an error; it never switches to mock identity. To return to the synthetic local demo, use a new terminal with no auth variables and run `npm run dev-server` (development defaults to demo). Production always uses connected mode and rejects demo mode. Use `ADDIN_BASE_URL=https://<approved-assets-host>/` only for a reviewed hosted build; keep the trailing slash. Build output contains public identifiers; never place tokens, passwords or secrets in these variables.

Register `brk-multihub://<approved-addin-authority>` as a SPA redirect for NAA, e.g. `brk-multihub://localhost:3000` for DEV. If fallback is approved, also register `https://<same-authority>/dialog-signin.html` as a SPA redirect and set `ADDIN_DIALOG_FALLBACK=true`. No implicit grant is needed. Both redirects and the exact HTTPS add-in origin must match the selected environment. Do not host these independent assets behind the management session gate: the first Office dialog page must load before sign-in.

The task pane checks `NestedAppAuth 1.1`. Supported hosts use `createNestablePublicClientApplication`, silent access-token acquisition and explicit interactive `acquireTokenPopup` when the user selects Sign in. Unsupported hosts offer the approved dialog path only when enabled. DialogOrigin 1.1 is required; messages must match the exact same origin and a cryptographic transaction nonce. The parent checks payload bounds, cancellation and a two-minute timeout. No interactive sign-in is automatically launched after an API failure.

The task pane keeps MSAL/token state in memory. The isolated dialog uses MSAL **session storage during its redirect transaction** (MSAL redirects cannot use a memory-only cache), clears the MSAL cache before returning the result and closes. Template data is never persisted by either client. Dialog cancellation or a same-account renewal failure retains the open editor; changing accounts clears the old library and unsaved editor. No mutations are automatically retried.

## Trusted platform ingress

Keep Easy Auth mandatory and HTTPS-only, the app's approved audience, restricted network and SCM policy, and the separate Easy Auth federated user-assigned identity. The app's system-assigned managed identity is the proposed read-only directory client. No function/browser key replaces authentication. The shared infrastructure's new `additionalFrontendOrigins` parameter defaults to empty, preserving other apps' host-derived trust. For this app, approve only exact independent asset origins; actual bound management hosts are always retained. Origins also affect Easy Auth redirect/POST trust, so review the whole allowlist. PROD rejects localhost origins.

After ingress, the API independently verifies RS256 using the fixed tenant-specific Microsoft JWKS endpoint, v2 issuer, `aud`, `tid`, `oid`, token times, `Templates.Access` and approved `azp`. ID tokens cannot be used as Bearer API tokens. Invalid Bearer requests never fall back to cookies. Management reuses `unimed_auth` behind Easy Auth and checks the signed, ingress-injected ID-token session metadata against that principal; an arbitrary principal header alone is rejected. This metadata check is not API access-token authentication. Easy Auth's upstream redirects/errors may precede application JSON errors; both clients reject redirects safely.

Every operation resolves enabled internal employee status and direct user membership in protected registered groups, then applies per-team policy. It ignores client/JWT role flags as business authority. Nested groups grant no roles. Unknown or failed directory verification denies access. Application Global Admin is an application group, never the tenant's Global Administrator directory role. Ordinary members use the authorised Outlook API and cannot fetch management HTML/assets or management data. CSRF checks require an approved Origin for cookie-authenticated writes.

API contract v1 is sent as `X-Email-Templates-Version: 1`; errors carry UUID correlation IDs. The management wrapper renews Easy Auth on use at five-minute intervals, checks current API identity if refresh fails, clears old state on identity/access changes and never stores provider tokens. M2 management is read-only; delegated SharePoint validation and bounded silent recovery remain M3 acceptance work before authoring is enabled.

## G1 manual acceptance after DEV approval

1. Record the approved tenant, API/SPA client IDs, group IDs, actual Function hostname, HTTPS add-in origin, redirect URIs, network route and operator-run deployment evidence. Never record tokens or secrets.
2. Configure the app's Entra/API settings and DEV origins as listed in the approval checklist. Use approved pilot employees, with one Leader, Editor, Member and no-access case. M2's protected registry contains logical team metadata and group mappings only; M3 will supply SharePoint registry/storage. Do not use local fixture membership as production authority.
3. Open management in an authenticated browser and the add-in in the user's own Classic Outlook. Confirm `/api/email-templates/me` resolves the same `tid/oid`; normal users are not required to use the management site. Record client build and observed CA/MFA behavior. Do not capture authorization headers.
4. Test silent NAA success, explicit consent/sign-in, expiry, cancellation, disabled/guest users, revoked membership, account switching and preservation of an unsaved same-account draft. For approved unsupported clients, test dialog success, cancellation, exact origin and nonce checks. An approved fallback must be actually tested, not inferred from a mock.
5. Test direct navigation to management routes and direct API calls as Member/Editor/Leader/Admin. Check own-team scopes, non-Active teams and no privileged navigation for Members. Invalid/expired/wrong-tenant/wrong-audience/missing-scope/unapproved-client tokens and forged principal headers must fail. Use administrator-approved test tooling; don't paste real tokens into tickets.
6. Confirm actual preflight/CORS, Easy Auth token-store metadata, network/ZPA reachability from Outlook's webview and dialog, callback behavior and safe failures. Run retention/renewal tests across idle expiry. These are external acceptance checks, not proven by local browser mocks.
7. Repeat unsent HTML/plain-text reply insertion, selection replacement, signature/quoted-history retention, inline/pop-out and existing shared-mailbox replies. Only the signed-in employee is authenticated; the shared mailbox is not an application identity. Do not send automatically.

No XML change is needed for local M2. Reopen the pane after restarting the server. For an approved asset-host change, increment the environment manifest version while retaining the GUID, replace all reviewed localhost asset URLs, validate the XML, remove only the previous custom add-in from the primary mailbox, then reinstall that reviewed XML through Outlook's sideload dialog. Do not edit registry settings or use the automatic debugging command.

Microsoft references reviewed for M2: [NAA configuration](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/enable-nested-app-authentication-in-your-add-in), [Office Dialog authentication](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/auth-with-office-dialog-api), [Outlook NAA sample](https://learn.microsoft.com/en-us/samples/officedev/office-add-in-samples/outlook-add-in-sso-naa/), [Easy Auth audiences](https://learn.microsoft.com/en-us/azure/app-service/configure-authentication-provider-microsoft).
