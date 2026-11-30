const { test, expect } = require("@playwright/test");
const fs = require("node:fs");
const path = require("node:path");

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["127.0.0.1", "localhost"].includes(url.hostname)) return route.continue();
    if (url.hostname === "appsforoffice.microsoft.com")
      return route.fulfill({
        contentType: "text/javascript",
        body: "/* Office is mocked by the local test harness. */",
      });
    return route.abort();
  });
  await page.addInitScript(() => {
    window.__officeTest = {
      body: "Existing reply\nSignature sentinel\nOriginal thread sentinel",
      format: "html",
      writes: [],
      failNext: false,
      cursor: 0,
      selectionLength: 0,
    };
    window.Office = {
      onReady(callback) {
        callback();
      },
      MailboxEnums: { ItemType: { Message: "message" } },
      CoercionType: { Html: "html", Text: "text" },
      AsyncResultStatus: { Failed: "failed", Succeeded: "succeeded" },
      context: {
        mailbox: {
          item: {
            itemType: "message",
            body: {
              getTypeAsync(callback) {
                setTimeout(
                  () => callback({ status: "succeeded", value: window.__officeTest.format }),
                  20
                );
              },
              setSelectedDataAsync(data, options, callback) {
                setTimeout(() => {
                  const state = window.__officeTest;
                  if (state.failNext) {
                    state.failNext = false;
                    callback({
                      status: "failed",
                      error: { message: "Selection changed", code: 5002 },
                    });
                    return;
                  }
                  state.body =
                    state.body.slice(0, state.cursor) +
                    data +
                    state.body.slice(state.cursor + state.selectionLength);
                  state.writes.push({ data, coercionType: options.coercionType });
                  callback({ status: "succeeded" });
                }, 100);
              },
            },
          },
        },
      },
    };
  });
  await page.goto("/taskpane.html");
  await expect(page.getByRole("button", { name: "Direct Debit", exact: false })).toBeVisible();
});

async function selectTeam(page, name) {
  const picker = page.getByRole("combobox", { name: "Team", exact: true });
  await picker.fill(name);
  await page.getByRole("option", { name, exact: true }).click();
}

test("UI-01/02/03/04: All Teams, searchable team combobox and independent content search", async ({
  page,
}) => {
  await expect(page.getByRole("combobox", { name: "Team", exact: true })).toHaveValue("All Teams");
  await expect(
    page.getByRole("list", { name: "Template results" }).getByRole("button")
  ).toHaveCount(3);
  await selectTeam(page, "Claims");
  await page.getByRole("searchbox", { name: "Search templates" }).fill("REIMBURSEMENT");
  await expect(
    page.getByRole("list", { name: "Template results" }).getByRole("button")
  ).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Claim progress" })).toBeVisible();
  await page.getByRole("combobox", { name: "Team", exact: true }).fill("Account");
  await expect(page.getByRole("option", { name: "Account Care", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "Claims", exact: true })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search templates" })).toHaveValue(
    "REIMBURSEMENT"
  );
});

test("UI-05/06: per-team edit controls and explicit team choice under All Teams", async ({
  page,
}) => {
  await page.getByRole("combobox", { name: "Demo persona" }).selectOption("editor");
  await selectTeam(page, "Claims");
  await expect(page.getByRole("heading", { name: "Claim progress" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit template", exact: true })).toHaveCount(0);
  await selectTeam(page, "All Teams");
  await page.getByRole("button", { name: "New template", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Template team" })).toHaveValue("");
  await page.getByRole("button", { name: "Save template", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Choose an editable team");
  await page
    .getByRole("combobox", { name: "Template team" })
    .selectOption({ label: "Account Care" });
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("UI fixture response");
  await page
    .getByRole("textbox", { name: "Template body", exact: true })
    .fill("A synthetic body about meadowlark.");
  await page.getByRole("button", { name: "Save template", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Template saved");
  await page.getByRole("searchbox", { name: "Search templates" }).fill("meadowlark");
  await expect(page.getByRole("heading", { name: "UI fixture response" })).toBeVisible();
});

test("UI-07: edit, confirmed archive and authorised restore", async ({ page }) => {
  await page.getByRole("button", { name: "Edit template", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Updated Direct Debit fixture");
  await page.getByRole("button", { name: "Save template", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Updated Direct Debit fixture" })).toBeVisible();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page.getByRole("region", { name: "Confirm archive" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm archive", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Updated Direct Debit fixture" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Template view" }).selectOption("Archived");
  await page
    .getByRole("list", { name: "Template results" })
    .getByRole("button", { name: "Updated Direct Debit fixture", exact: false })
    .click();
  await expect(page.getByRole("button", { name: "Insert Template", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Restore template", exact: true }).click();
  await page.getByRole("combobox", { name: "Template view" }).selectOption("Published");
  await expect(page.getByRole("heading", { name: "Updated Direct Debit fixture" })).toBeVisible();
});

test("UI-09: insert preserves mock signature/thread, uses HTML/text and reports Office errors", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Insert Template", exact: true }).dblclick();
  await expect(page.getByRole("status")).toContainText("Template inserted");
  let state = await page.evaluate(() => window.__officeTest);
  expect(state.writes).toHaveLength(1);
  expect(state.writes[0].coercionType).toBe("html");
  expect(state.body).toContain("Signature sentinel\nOriginal thread sentinel");
  expect(state.body).toContain("<strong>");
  await page.evaluate(() => {
    window.__officeTest.format = "text";
    window.__officeTest.failNext = true;
  });
  await page.getByRole("button", { name: "Insert Template", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Selection changed");
  await page.getByRole("button", { name: "Insert Template", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Template inserted");
  state = await page.evaluate(() => window.__officeTest);
  expect(state.writes).toHaveLength(2);
  expect(state.writes[1].coercionType).toBe("text");
  expect(state.writes[1].data).not.toMatch(/<[^>]+>/);
  expect(state.body).toContain("Signature sentinel\nOriginal thread sentinel");
});

test("UI-10: session switch clears prior data and ordinary member has no management controls", async ({
  page,
}) => {
  await page.getByRole("combobox", { name: "Demo persona" }).selectOption("none");
  await expect(page.getByRole("status")).toContainText("do not have access");
  await expect(page.getByRole("list", { name: "Template results" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New template", exact: true })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Demo persona" }).selectOption("member");
  await expect(page.getByRole("button", { name: "Insert Template", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit template", exact: true })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Template view" })).toHaveCount(0);
});

test("narrow pane supports keyboard team selection without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  const picker = page.getByRole("combobox", { name: "Team", exact: true });
  await picker.fill("Claims");
  await picker.press("ArrowDown");
  await picker.press("Enter");
  await expect(page.getByRole("heading", { name: "Claim progress" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
});

test("capture M1 review screenshots with synthetic data", async ({ page }) => {
  const images = path.resolve(__dirname, "../../docs/images");
  fs.mkdirSync(images, { recursive: true });
  await page.screenshot({ path: path.join(images, "m1-library.png"), fullPage: true });
  await page.getByRole("button", { name: "Edit template", exact: true }).click();
  await page.screenshot({ path: path.join(images, "m1-editor.png"), fullPage: true });
});
