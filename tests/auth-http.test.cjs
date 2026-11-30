const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/load-ts.cjs");
const { validateAuthConfig } = load("src/auth/config.ts");
const { TokenSession } = load("src/auth/TokenSession.ts");
const { HttpApi } = load("src/api/HttpApi.ts");
const { signInWithDialog } = load("src/auth/officeDialog.ts");
const { MsalTokenDriver, msalConfiguration } = load("src/auth/msal.ts");
const config = {
  tenantId: "10000000-0000-4000-8000-000000000001",
  clientId: "90000000-0000-4000-8000-000000000002",
  apiBaseUrl: "https://api.example.invalid/api/email-templates",
  scope: "api://90000000-0000-4000-8000-000000000001/Templates.Access",
  enableDialogFallback: true,
};
const result = (key = "account-a") => ({
  accessToken: "synthetic-test-token",
  accountKey: key,
  expiresAt: Date.now() + 3600000,
});
const team = "20000000-0000-4000-8000-000000000001";
const template = "40000000-0000-4000-8000-000000000001";

test("connected configuration requires a single tenant, own API scope and exact HTTPS API URL", () => {
  assert.equal(validateAuthConfig(config).scope, config.scope);
  for (const invalid of [
    { tenantId: "common" },
    { clientId: "" },
    { scope: "User.Read" },
    { scope: "https://graph.microsoft.com/.default" },
    { apiBaseUrl: "http://api.example.invalid/api/email-templates" },
    { apiBaseUrl: "https://user:password@api.example.invalid/api/email-templates" },
    { apiBaseUrl: config.apiBaseUrl + "?token=secret" },
  ])
    assert.throws(() => validateAuthConfig({ ...config, ...invalid }), {
      code: "AUTH_NOT_CONFIGURED",
    });
});

test("silent acquisition never starts interactive sign-in; same-account renewal preserves the view", async () => {
  let interactive = 0,
    changes = 0;
  const session = new TokenSession({
    silent: async () => result(),
    interactive: async () => {
      interactive++;
      return result();
    },
  });
  session.subscribe(() => changes++);
  await session.getToken();
  assert.equal(interactive, 0);
  await session.signIn();
  assert.equal(changes, 0);
  assert.equal(interactive, 1);
});

test("a changed account clears prior view and rejects the in-flight operation", async () => {
  let key = "account-a",
    changes = 0;
  const session = new TokenSession({
    silent: async () => result(key),
    interactive: async () => result(key),
  });
  session.subscribe(() => changes++);
  await session.getToken();
  key = "account-b";
  await assert.rejects(session.getToken(), { code: "ACCOUNT_CHANGED" });
  assert.equal(changes, 1);
  assert.equal(await session.getToken(), "synthetic-test-token");
});

test("expired or incomplete token results are not used and duplicate sign-in shares one operation", async () => {
  let calls = 0;
  const session = new TokenSession({
    silent: async () => ({ ...result(), expiresAt: 1 }),
    interactive: async () => {
      calls++;
      await Promise.resolve();
      return result();
    },
  });
  await assert.rejects(session.getToken(), { code: "SIGN_IN_REQUIRED" });
  await Promise.all([session.signIn(), session.signIn()]);
  assert.equal(calls, 1);
});

test("HTTP transport uses only bearer authentication and never follows sign-in redirects or replays writes", async () => {
  const calls = [];
  const tokens = { getToken: async () => "synthetic-test-token" };
  const api = new HttpApi(config.apiBaseUrl, tokens, async (url, options) => {
    calls.push({ url, options });
    return new Response(
      JSON.stringify({
        error: {
          code: "stale_template",
          message: "Reload before saving.",
          correlationId: "test-reference",
        },
      }),
      { status: 412 }
    );
  });
  const draft = {
    title: "Fixture",
    subject: "",
    bodyHtml: "<p>Fixture</p>",
    category: "",
    keywords: "",
    sortOrder: 0,
    bodyText: "not a writable field",
    isGlobalAdmin: true,
  };
  await assert.rejects(api.updateTemplate(team, template, draft, '"1"'), {
    status: 412,
    correlationId: "test-reference",
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.headers.Authorization, "Bearer synthetic-test-token");
  assert.equal(calls[0].options.headers["If-Match"], '"1"');
  assert.equal(calls[0].options.headers["X-Email-Templates-Version"], "1");
  assert.equal(JSON.parse(calls[0].options.body).bodyText, undefined);
  assert.equal(JSON.parse(calls[0].options.body).isGlobalAdmin, undefined);
});

test("HTTP network failures are safe and never contain the token or raw upstream details", async () => {
  const api = new HttpApi(
    config.apiBaseUrl,
    { getToken: async () => "synthetic-test-token" },
    async () => {
      throw new Error("Raw sensitive connection details");
    }
  );
  await assert.rejects(
    api.getMe(),
    (error) => error.status === 503 && !/synthetic-test-token|Raw sensitive/.test(error.message)
  );
});

test("NAA requests only the configured custom API scope and keeps the task-pane cache in memory", async () => {
  const previous = global.Office;
  global.Office = {
    context: { requirements: { isSetSupported: (name) => name === "NestedAppAuth" } },
  };
  const calls = [];
  try {
    const driver = new MsalTokenDriver(config);
    driver.client = Promise.resolve({
      acquireTokenSilent: async (request) => {
        calls.push(request);
        return {
          accessToken: "synthetic",
          account: { homeAccountId: "a" },
          expiresOn: new Date(Date.now() + 3600000),
        };
      },
    });
    await driver.silent();
    assert.deepEqual(calls[0].scopes, [config.scope]);
    assert.equal(msalConfiguration(config).cache.cacheLocation, "memoryStorage");
  } finally {
    global.Office = previous;
  }
});

function dialogFixture() {
  const handlers = {};
  let opened,
    closed = 0;
  global.Office = {
    AsyncResultStatus: { Succeeded: "succeeded", Failed: "failed" },
    EventType: { DialogMessageReceived: "message", DialogEventReceived: "event" },
    context: {
      requirements: { isSetSupported: () => true },
      ui: {
        displayDialogAsync: (url, options, callback) => {
          opened = { url, options };
          callback({
            status: "succeeded",
            value: {
              close: () => closed++,
              addEventHandler: (type, handler) => {
                handlers[type] = handler;
              },
            },
          });
        },
      },
    },
  };
  return {
    handlers,
    get opened() {
      return opened;
    },
    get closed() {
      return closed;
    },
  };
}

test("secure Office dialog verifies exact origin and transaction nonce before accepting a token", async () => {
  const previous = global.Office;
  try {
    const fixture = dialogFixture();
    const pending = signInWithDialog(config);
    const nonce = new URLSearchParams(new URL(fixture.opened.url).hash.slice(1)).get("nonce");
    assert.equal(new URL(fixture.opened.url).origin, window.location.origin);
    assert.equal(fixture.opened.options.displayInIframe, false);
    fixture.handlers.message({
      origin: window.location.origin,
      message: JSON.stringify({ type: "email-templates-auth", nonce, ...result() }),
    });
    assert.equal((await pending).accountKey, "account-a");
    assert.equal(fixture.closed, 1);
  } finally {
    global.Office = previous;
  }
});

test("forged dialog origins/nonces and missing secure-origin support fail closed", async () => {
  const previous = global.Office;
  try {
    for (const origin of [undefined, "https://attacker.example.invalid", window.location.origin]) {
      const fixture = dialogFixture();
      const pending = signInWithDialog(config);
      fixture.handlers.message({
        origin,
        message: JSON.stringify({ type: "email-templates-auth", nonce: "wrong", ...result() }),
      });
      await assert.rejects(pending, { code: "SIGN_IN_INVALID" });
      assert.equal(fixture.closed, 1);
    }
    dialogFixture();
    Office.context.requirements.isSetSupported = () => false;
    await assert.rejects(signInWithDialog(config), { code: "SIGN_IN_UNSUPPORTED" });
  } finally {
    global.Office = previous;
  }
});
