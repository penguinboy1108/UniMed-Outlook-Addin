const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "../dist");
const files = fs.readdirSync(root).filter((file) => /\.(js|map)$/.test(file));
assert.ok(files.length > 0, "Build the production bundle first.");
for (const file of files) {
  const content = fs.readFileSync(path.join(root, file), "utf8");
  for (const marker of [
    "M1_SYNTHETIC_FIXTURES_ONLY",
    "Demo multi-team user",
    "multi@example.invalid",
    "class MockApi",
  ]) {
    assert.ok(
      !content.includes(marker),
      `Mock content leaked into production: ${file} (${marker})`
    );
  }
}
console.log("Production JavaScript and source maps exclude development fixtures/providers.");
