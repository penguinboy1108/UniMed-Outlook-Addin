const { test, expect } = require("@playwright/test");

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    ["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort()
  );
  await page.goto("/auth-harness.html");
});

test("sign-in is explicit and a failed same-account renewal preserves the unsaved editor", async ({
  page,
}) => {
  await expect(page.getByRole("alert")).toContainText("Select Sign in");
  expect(await page.evaluate(() => window.authTest.interactiveCalls)).toBe(0);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "New template", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Keep this unsaved draft");
  await page.evaluate(() => {
    window.authTest.rejectSignIn = true;
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Microsoft sign-in was not completed.");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Keep this unsaved draft");
  await page.evaluate(() => {
    window.authTest.rejectSignIn = false;
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Keep this unsaved draft");
  expect(
    await page.evaluate(() => Object.keys(localStorage).length + Object.keys(sessionStorage).length)
  ).toBe(0);
});

test("an account change removes the previous account library and unsaved editor", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "New template", exact: true }).click();
  await page.getByLabel("Title", { exact: true }).fill("Previous user draft");
  await page.evaluate(() => {
    window.authTest.persona = "member";
  });
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New template", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Claim progress/ })).toHaveCount(0);
});
