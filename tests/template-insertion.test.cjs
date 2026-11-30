const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");
const { load } = require("./helpers/load-ts.cjs");

function compile(relativePath) {
  return ts.transpileModule(fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
}

const templateExports = {};
vm.runInNewContext(compile("src/taskpane/templates.ts"), { exports: templateExports });
const { directDebitTemplate } = templateExports;
const insertionCode = compile("src/taskpane/taskpane.ts");
const content = load("src/domain/content.ts");

function loadInsertion(office) {
  const exports = {};
  vm.runInNewContext(insertionCode, {
    exports,
    Office: office,
    require: (name) => {
      assert.equal(name, "../domain/content");
      return content;
    },
  });
  return (template = { bodyHtml: directDebitTemplate.html }) => exports.insertTemplate(template);
}

function fixture({
  format = "html",
  formatError,
  insertError,
  insertThrow,
  deferInsert = false,
} = {}) {
  const calls = [];
  let finishInsert;
  const body = {
    getTypeAsync(callback) {
      calls.push("getTypeAsync");
      queueMicrotask(() =>
        callback(
          formatError
            ? { status: "failed", error: formatError }
            : { status: "succeeded", value: format }
        )
      );
    },
    setSelectedDataAsync(data, options, callback) {
      calls.push({ method: "setSelectedDataAsync", data, coercionType: options.coercionType });
      if (insertThrow) throw new Error(insertThrow);
      finishInsert = () =>
        callback(insertError ? { status: "failed", error: insertError } : { status: "succeeded" });
      if (!deferInsert) queueMicrotask(finishInsert);
    },
  };
  const office = {
    context: { mailbox: { item: { itemType: "message", body } } },
    MailboxEnums: { ItemType: { Message: "message" } },
    CoercionType: { Html: "html", Text: "text" },
    AsyncResultStatus: { Failed: "failed", Succeeded: "succeeded" },
  };
  return { office, calls, insert: loadInsertion(office), finish: () => finishInsert() };
}

test("HTML reply inserts formatted template using only format detection and selection insertion", async () => {
  const { insert, calls } = fixture();
  await insert();
  assert.equal(calls.length, 2);
  assert.equal(calls[0], "getTypeAsync");
  assert.equal(calls[1].method, "setSelectedDataAsync");
  assert.equal(calls[1].coercionType, "html");
  assert.equal(calls[1].data, directDebitTemplate.html);
  assert.match(
    calls[1].data,
    /<strong>when your cover started, the timing of your payment cycle, or any changes made to your policy<\/strong>/
  );
});

test("plain-text reply gets paragraphs without HTML tags or markdown emphasis", async () => {
  const { insert, calls } = fixture({ format: "text" });
  await insert();
  assert.equal(calls[1].coercionType, "text");
  assert.equal(calls[1].data, directDebitTemplate.text);
  assert.match(calls[1].data, /^Hi,\r\n\r\nThank you for getting in touch\./);
  assert.match(calls[1].data, /Kind regards,\r\n\r\n$/);
  assert.doesNotMatch(calls[1].data, /<[^>]+>|\*\*/);
});

test("insertion promise waits for the Office completion callback", async () => {
  const { insert, finish } = fixture({ deferInsert: true });
  let completed = false;
  const pending = insert().then(() => {
    completed = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completed, false);
  finish();
  await pending;
  assert.equal(completed, true);
});

test("format detection failure is actionable and makes no body write", async () => {
  const { insert, calls } = fixture({ formatError: { message: "Host unavailable", code: 5001 } });
  await assert.rejects(
    insert(),
    /Could not determine the email format: Host unavailable \(code 5001\)/
  );
  assert.deepEqual(calls, ["getTypeAsync"]);
});

test("asynchronous insertion failure rejects with the Office error", async () => {
  const { insert } = fixture({ insertError: { message: "Selection changed", code: 5002 } });
  await assert.rejects(insert(), /Could not insert the template: Selection changed \(code 5002\)/);
});

test("synchronous insertion exception is caught inside the asynchronous format callback", async () => {
  const { insert } = fixture({ insertThrow: "Message was closed" });
  await assert.rejects(insert(), /Message was closed/);
});

test("unsupported body format makes no write", async () => {
  const { insert, calls } = fixture({ format: "unknown" });
  await assert.rejects(insert(), /HTML or plain-text reply/);
  assert.deepEqual(calls, ["getTypeAsync"]);
});

test("opening outside Outlook returns guidance", async () => {
  await assert.rejects(loadInsertion(undefined)(), /Open UniMed Templates from an email reply/);
});

test("missing active item or compose API returns guidance without writing", async () => {
  const { office } = fixture();
  office.context.mailbox.item = undefined;
  await assert.rejects(loadInsertion(office)(), /reply or compose mode/);
  office.context.mailbox.item = { itemType: "message", body: { getTypeAsync() {} } };
  await assert.rejects(loadInsertion(office)(), /reply or compose mode/);
});

test("appointment context is rejected before accessing its body", async () => {
  const { office, calls } = fixture();
  office.context.mailbox.item.itemType = "appointment";
  await assert.rejects(loadInsertion(office)(), /reply or compose mode/);
  assert.deepEqual(calls, []);
});
