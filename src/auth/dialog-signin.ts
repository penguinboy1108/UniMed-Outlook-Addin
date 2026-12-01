import { PublicClientApplication } from "@azure/msal-browser";
import { validateAuthConfig } from "./config";
import { msalConfiguration } from "./msal";

/* global Office, __ADDIN_CONFIG__, window, document, URLSearchParams */

async function start() {
  const config = validateAuthConfig(__ADDIN_CONFIG__);
  const key = "email-templates-dialog-transaction";
  const incoming = new URLSearchParams(window.location.hash.slice(1)).get("nonce");
  if (incoming)
    window.sessionStorage.setItem(key, JSON.stringify({ nonce: incoming, startedAt: Date.now() }));
  const transaction = JSON.parse(window.sessionStorage.getItem(key) || "null");
  if (
    !transaction ||
    typeof transaction.nonce !== "string" ||
    Date.now() - transaction.startedAt > 120000
  )
    throw new Error();
  const send = (value: object) => {
    window.sessionStorage.removeItem(key);
    Office.context.ui.messageParent(
      JSON.stringify({ type: "email-templates-auth", nonce: transaction.nonce, ...value }),
      { targetOrigin: window.location.origin }
    );
  };
  try {
    // Redirects need MSAL's temporary state across this dialog's page navigation.
    // This dialog has isolated session storage, which is cleared before returning.
    const client = new PublicClientApplication({
      ...msalConfiguration(config),
      cache: { cacheLocation: "sessionStorage", cacheRetentionDays: 0 },
    });
    await client.initialize();
    const result = await client.handleRedirectPromise();
    if (result?.accessToken) {
      const payload = {
        accessToken: result.accessToken,
        accountKey: result.account?.homeAccountId || "",
        expiresAt: result.expiresOn?.getTime() || 0,
      };
      await client.clearCache();
      send(payload);
      return;
    }
    // The task pane uses only memory; no application code stores access/refresh tokens.
    await client.acquireTokenRedirect({
      scopes: [config.scope],
      redirectUri: `${window.location.origin}/dialog-signin.html`,
    });
  } catch {
    send({ error: true });
  }
}

Office.onReady(() => {
  void start().catch(() => {
    document.getElementById("status").textContent =
      "This sign-in transaction expired. Close this dialog and select Sign in again.";
  });
});
