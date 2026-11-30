const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/load-ts.cjs");
const { createFixtures, TEAM_IDS, DEMO_TENANT } = load("src/api/mock/fixtures.ts");
const { MockApi } = load("src/api/mock/MockApi.ts");
const providers = load("src/api/mock/providers.ts");
const { allPages } = load("src/api/pagination.ts");
const { sanitizeHtml, textFromHtml, validateDraft } = load("src/domain/content.ts");
const { effectiveRole } = load("src/domain/policy.ts");
const { createApplicationRuntime } = load("src/api/runtime.ts");

function fixture(persona = "multi", data = createFixtures()) {
  const auth = new providers.MockAuth(data);
  auth.selectPersona(persona);
  const audit = new providers.MockAudit();
  const api = new MockApi(
    auth,
    new providers.MockAuthorisation(data, new providers.MockMembership(data)),
    new providers.MockTeams(data),
    new providers.MockTemplates(data),
    audit
  );
  return { api, auth, audit, data };
}
const draft = {
  title: "New fixture",
  subject: "Optional subject",
  bodyHtml: "<p>A new synthetic response.</p>",
  category: "Test",
  keywords: "bluebird",
  sortOrder: 0,
};

test("UI-01: default all-teams query exposes only accessible active teams", async () => {
  const { api } = fixture();
  assert.equal((await api.listTeams()).items.length, 3);
  const { items } = await api.listTemplates({});
  assert.equal(items.length, 3);
  assert.ok(items.every((item) => ![TEAM_IDS.disabled, TEAM_IDS.private].includes(item.teamId)));
  assert.ok(items.every((item) => item.status === "Published"));
});

test("UI-03/04: team and independent case-insensitive body/subject/category/keyword search combine", async () => {
  const { api } = fixture();
  const bodyOnly = await api.listTemplates({ teamId: TEAM_IDS.claims, search: "REIMBURSEMENT" });
  assert.equal(bodyOnly.items.length, 1);
  assert.ok(!bodyOnly.items[0].title.toLowerCase().includes("reimbursement"));
  assert.equal(
    (await api.listTemplates({ teamId: TEAM_IDS.accountCare, search: "reimbursement" })).items
      .length,
    0
  );
  for (const search of ["Your direct debit", "PAYMENTS", "BANKING"]) {
    assert.equal((await api.listTemplates({ search })).items.length, 1);
  }
});

test("UI-05: Editor in one team cannot write to a team where they are Member", async () => {
  const { api } = fixture("editor");
  await api.createTemplate(TEAM_IDS.accountCare, draft);
  await assert.rejects(api.createTemplate(TEAM_IDS.claims, draft), { status: 403 });
  const claims = (await api.listTemplates({ teamId: TEAM_IDS.claims })).items[0];
  for (const write of [
    () => api.updateTemplate(claims.teamId, claims.id, draft, claims.etag),
    () => api.archiveTemplate(claims.teamId, claims.id, claims.etag),
    () => api.restoreTemplate(claims.teamId, claims.id, claims.etag),
    () => api.listVersions(claims.teamId, claims.id),
  ])
    await assert.rejects(write(), { status: 403 });
});

test("UI-06: creation requires an explicit authorised logical team UUID", async () => {
  const { api } = fixture();
  await assert.rejects(api.createTemplate("", draft), { status: 400 });
  await assert.rejects(api.createTemplate(TEAM_IDS.private, draft), { status: 404 });
  await assert.rejects(api.createTemplate(TEAM_IDS.disabled, draft), { status: 404 });
});

test("UI-07: archive is excluded from published results, restore creates a new current revision", async () => {
  const { api, audit } = fixture();
  const created = await api.createTemplate(TEAM_IDS.accountCare, draft);
  const archived = await api.archiveTemplate(created.teamId, created.id, created.etag);
  assert.equal(archived.status, "Archived");
  assert.notEqual(archived.etag, created.etag);
  assert.ok(!(await api.listTemplates({})).items.some((item) => item.id === created.id));
  assert.ok(
    (await api.listTemplates({ status: "Archived" })).items.some((item) => item.id === created.id)
  );
  const restored = await api.restoreTemplate(archived.teamId, archived.id, archived.etag);
  assert.equal(restored.status, "Published");
  assert.equal((await api.listVersions(restored.teamId, restored.id)).items.length, 2);
  assert.ok(audit.events.every((event) => !JSON.stringify(event).includes(draft.bodyHtml)));
  assert.equal(audit.events.filter((event) => event.outcome === "Succeeded").length, 3);
});

test("UI-08: concurrent and wildcard updates reject with 412 without overwriting current content", async () => {
  const { api } = fixture();
  const item = (await api.listTemplates({ teamId: TEAM_IDS.accountCare })).items[0];
  const results = await Promise.allSettled([
    api.updateTemplate(item.teamId, item.id, { ...draft, title: "First editor" }, item.etag),
    api.updateTemplate(item.teamId, item.id, { ...draft, title: "Second editor" }, item.etag),
  ]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(results.find((result) => result.status === "rejected").reason.status, 412);
  assert.equal((await api.getTemplate(item.teamId, item.id)).title, "First editor");
  await assert.rejects(api.updateTemplate(item.teamId, item.id, draft, "*"), { status: 412 });
});

test("UI-10: no-team user receives no data; members cannot access archives or management history", async () => {
  const { api, auth } = fixture("none");
  assert.equal((await api.listTeams()).items.length, 0);
  assert.equal((await api.listTemplates({})).items.length, 0);
  assert.equal((await api.getMe()).canAccessManagementApp, false);
  auth.selectPersona("member");
  await assert.rejects(api.listTemplates({ teamId: TEAM_IDS.accountCare, status: "Archived" }), {
    status: 403,
  });
  assert.equal((await api.listTemplates({ status: "Archived" })).items.length, 0);
  await assert.rejects(
    api.getTemplate(TEAM_IDS.accountCare, "40000000-0000-4000-8000-000000000004"),
    { status: 403 }
  );
});

test("UI-11: another configured fixture team appears without any UI or routing changes", async () => {
  const data = createFixtures();
  const team = {
    ...data.teams[0],
    id: "20000000-0000-4000-8000-000000000099",
    key: "new-library",
    name: "New Library",
  };
  data.teams.push(team);
  data.memberships.push({
    teamId: team.id,
    tenantId: DEMO_TENANT,
    objectId: data.users[1].objectId,
    role: "Member",
  });
  const { api } = fixture("multi", data);
  assert.ok((await api.listTeams()).items.some((item) => item.id === team.id));
});

test("published search follows current sanitised HTML after a direct repository edit", async () => {
  const { api, data } = fixture();
  data.templates[0].bodyText = "outdated-index";
  data.templates[0].bodyHtml = "<p>Current glacier wording</p>";
  assert.equal((await api.listTemplates({ search: "glacier" })).items.length, 1);
  assert.equal((await api.listTemplates({ search: "outdated-index" })).items.length, 0);
});

test("HTML write/read sanitizer removes executable content, media, unsafe URLs and tracking styles", async () => {
  const { api } = fixture();
  const html =
    '<p id="clobber" onclick="alert(1)" style="background:url(https://tracker.invalid)">Hello <strong>there</strong></p><img src="https://tracker.invalid/pixel"><script>alert(1)</script><iframe src="https://tracker.invalid"></iframe><svg onload="alert(1)"></svg><a href="javascript:alert(1)">bad</a><a href="https://example.invalid/info">safe</a>';
  const item = await api.createTemplate(TEAM_IDS.accountCare, { ...draft, bodyHtml: html });
  assert.doesNotMatch(item.bodyHtml, /script|onclick|style=|<img|<iframe|<svg|javascript:|id=/i);
  assert.match(item.bodyHtml, /<strong>there<\/strong>/);
  assert.match(item.bodyHtml, /href="https:\/\/example.invalid\/info"/);
  assert.equal(textFromHtml("<p>One</p><p>Two<br>Three</p>"), "One\n\nTwo\nThree");
  assert.throws(() => validateDraft({ ...draft, bodyHtml: "<img src=x>" }), { status: 400 });
  assert.throws(() => sanitizeHtml("x".repeat(50001)), { status: 400 });
});

test("role assertions returned to the browser cannot grant rights; revoked membership is checked again", async () => {
  const { api, data } = fixture("member");
  const displayed = await api.getMe();
  displayed.isGlobalAdmin = true;
  displayed.teams[0].role = "Leader";
  await assert.rejects(api.createTemplate(TEAM_IDS.accountCare, draft), { status: 403 });
  data.memberships = [];
  assert.equal((await api.listTemplates({})).items.length, 0);
  data.users[3].enabled = false;
  await assert.rejects(api.getMe(), { status: 403 });
});

test("role precedence and application admin remain scoped to active teams", async () => {
  assert.equal(effectiveRole(["Member", "Editor", "Leader"]), "Leader");
  const { api } = fixture("admin");
  assert.equal((await api.listTeams()).items.length, 4);
  await assert.rejects(api.createTemplate(TEAM_IDS.disabled, draft), { status: 404 });
});

test("all pages are collected without truncation and a repeated cursor fails clearly", async () => {
  const { api } = fixture();
  const items = await allPages((cursor) => api.listTemplates({ pageSize: 1, cursor }));
  assert.equal(items.length, 3);
  await assert.rejects(
    allPages(async () => ({ items: [1], nextCursor: "same" })),
    { status: 503 }
  );
});

test("production cannot enable a mock provider, even if it was previously constructed", async () => {
  const { api } = fixture();
  global.__BUILD_MODE__ = "production";
  try {
    for (const Provider of [
      providers.MockAuth,
      providers.MockTeams,
      providers.MockTemplates,
      providers.MockMembership,
      providers.MockDirectory,
      providers.MockAudit,
    ]) {
      assert.throws(() => new Provider(createFixtures()), { status: 503 });
    }
    await assert.rejects(api.getMe(), { status: 503 });
    await assert.rejects(createApplicationRuntime(), { status: 503, code: "AUTH_NOT_CONFIGURED" });
  } finally {
    global.__BUILD_MODE__ = "test";
  }
});

test("a development build hosted outside loopback cannot start fixture providers", () => {
  const previous = global.location;
  global.location = { hostname: "untrusted.example.invalid" };
  try {
    assert.throws(() => new providers.MockAuth(createFixtures()), {
      status: 503,
      code: "MOCKS_FORBIDDEN",
    });
  } finally {
    global.location = previous;
  }
});
