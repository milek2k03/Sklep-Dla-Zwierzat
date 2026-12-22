import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import ts from "typescript";

const require = createRequire(import.meta.url);
process.env.EBOOK_ACCESS_SECRET = randomUUID();
const jar = new Map(),
  limits = new Map(),
  messages = [];
const order = {
  id: randomUUID(),
  customer_email: "buyer@example.org",
  delivery_method: "pdf",
  status: "paid",
  paid_at: "2026-01-01",
  stripe_payment_intent_id: "pi_test",
  order_items: [
    { id: randomUUID(), product_name: "Test", product_slug: "test" },
  ],
};
const original = await PDFDocument.create();
original.addPage();
original.addPage();
const bytes = await original.save();
const db = {
  from() {
    return this;
  },
  select() {
    return this;
  },
  eq() {
    return this;
  },
  maybeSingle() {
    return { data: order };
  },
  rpc(_, args) {
    const n = (limits.get(args.p_key) || 0) + 1;
    limits.set(args.p_key, n);
    return { single: () => ({ data: { allowed: n <= args.p_limit } }) };
  },
  storage: {
    from: () => ({ download: async () => ({ data: new Blob([bytes]) }) }),
  },
};
const mocks = {
  localMode: () => false,
  createSupabaseServiceClient: () => db,
  cookies: async () => ({
    get: (k) => jar.get(k),
    set: (k, value, opts) => jar.set(k, { value, opts }),
  }),
  redirect: (url) => {
    throw Error(url);
  },
  getServerRequestClientIp: async () => "localhost",
  getEmailEnv: () => ({ storeFromEmail: "sender@example.org" }),
  getResendClient: () => ({
    emails: {
      send: async (m) => {
        messages.push(m);
        return { data: { id: "fake" } };
      },
    },
  }),
};
function load(file) {
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const mod = {};
  new Function("exports", "require", code)(mod, (key) =>
    key === "next/server" || key === "pdf-lib" || key.startsWith("node:")
      ? require(key)
      : mocks,
  );
  Object.assign(mocks, mod);
}
load("src/lib/downloads.ts");
load("src/lib/watermark.ts");
load("src/app/pobierz/[token]/actions.ts");
load("src/app/pobierz/[token]/plik/route.ts");
const [{ url }] = await mocks.downloadLinks(order);
const token = url.split("/").pop();
const get = () =>
  mocks.GET(new Request(url + "/plik"), { params: Promise.resolve({ token }) });
assert.equal((await get()).status, 303);
assert.equal(await mocks.purchase(token + "x"), null);
await assert.rejects(mocks.requestCode(token), /stan=kod/);
await assert.rejects(mocks.requestCode(token), /stan=limit/);
assert.equal(messages.length, 1);
assert.equal(messages[0].to, order.customer_email);
const code = messages[0].text.match(/\d{6}/)[0];
const attempt = (value) =>
  mocks.confirmCode(
    token,
    new URLSearchParams({ code: value, remember: "on" }),
  );
const old = jar.get("sc_code");
await assert.rejects(
  attempt(code === "000000" ? "111111" : "000000"),
  /stan=zly/,
);
assert.equal((await get()).status, 303);
await assert.rejects(attempt(code), (e) => e.message.endsWith(token));
assert.equal(jar.get("sc_reader").opts.maxAge, 2592000);
assert.equal(await mocks.verified("different owner"), false);
const response = await get();
assert.equal(response.status, 200);
const pdf = await PDFDocument.load(await response.arrayBuffer());
assert.equal(pdf.getPageCount(), 2);
for (const page of pdf.getPages()) {
  const streams = page.node
    .Contents()
    .asArray()
    .map((ref) => pdf.context.lookup(ref));
  assert(
    streams.some((stream) =>
      inflateSync(stream.contents)
        .toString()
        .includes(
          Buffer.from(order.customer_email).toString("hex").toUpperCase(),
        ),
    ),
  );
}
order.refund_total = 2;
assert.equal((await get()).status, 404);
order.refund_total = 0;
await assert.rejects(mocks.forget(token), (e) => e.message.endsWith(token));
assert.equal((await get()).status, 303);
jar.set("sc_code", old);
await assert.rejects(attempt(code), /stan=wygasl/);
for (let i = 0; i < 3; i++)
  await assert.rejects(attempt(code), /stan=proby|stan=wygasl/);
await assert.rejects(attempt(code), /stan=proby/);
jar.set("sc_code", { value: "nonce.1.expired" });
await assert.rejects(attempt(code), /stan=wygasl/);
order.status = "new";
assert.deepEqual(await mocks.downloadLinks(order), []);
console.log(
  "PASS: recipient, OTP limits and replay, browser trust, refunds, watermark on every page",
);
