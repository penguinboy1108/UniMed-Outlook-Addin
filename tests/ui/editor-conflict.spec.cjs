const { test, expect } = require("@playwright/test");

test("UI-08: stale save retains the draft and requires explicit reload before a successful save", async ({
  page,
}) => {
  await page.route("**/*", (route) =>
    ["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort()
  );
  await page.goto("/editor-harness.html");
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await title.fill("My unsaved draft");
  await page.getByRole("button", { name: "Save template", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("This template changed");
  await expect(title).toHaveValue("My unsaved draft");
  await expect(page.getByRole("button", { name: "Save template", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Discard edits and load latest", exact: true }).click();
  await expect(title).toHaveValue("Saved elsewhere");
  await page.getByRole("button", { name: "Save template", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Saved after conflict review");
});
