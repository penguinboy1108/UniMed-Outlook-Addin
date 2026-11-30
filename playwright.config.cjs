const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests/ui",
  testMatch: "*.spec.cjs",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30000,
  reporter: "list",
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL || "msedge",
    baseURL: "http://127.0.0.1:3210",
    viewport: { width: 360, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node tests/ui/serve.cjs",
    url: "http://127.0.0.1:3210/taskpane.html",
    reuseExistingServer: false,
    timeout: 15000,
  },
});
