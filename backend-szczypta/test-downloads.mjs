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
const history = [];
const db = {
  from(table) {
    if (table === "order_events")
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        data: history,
        insert(event) {
          history.push(event);
          return { error: null };
        },
      };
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

// Exercise the real order templates with a simulated Resend transport.
load("src/lib/format.ts");
load("src/lib/email/order-emails.ts");
Object.assign(mocks, {
  hasEmailEnv: () => true,
  getEmailEnv: () => ({
    storeFromEmail: "sender@example.org",
    salesNotificationEmail: "admin@example.org",
  }),
});
Object.assign(order, { status: "paid", total: 2, order_number: "TEST" });
messages.length = 0;
await mocks.sendPaidOrderEmails(order);
assert.equal(messages.length, 2);
const buyer = messages.find((m) => m.to === order.customer_email);
assert.equal(buyer.attachments.length, 1);
assert.equal(buyer.attachments[0].filename, "test.pdf");
assert(!buyer.html.includes("/pobierz/") && !buyer.text.includes("/pobierz/"));
assert(!messages.find((m) => m.to === "admin@example.org").attachments);
assert.equal(typeof buyer.attachments[0].content, "string");
const attachmentBytes = Buffer.from(buyer.attachments[0].content, "base64");
assert.deepEqual(attachmentBytes.slice(0, 4), Buffer.from("%PDF"));
const attached = await PDFDocument.load(attachmentBytes);
for (const page of attached.getPages()) {
  assert(
    page.node
      .Contents()
      .asArray()
      .some((ref) =>
        inflateSync(attached.context.lookup(ref).contents)
          .toString()
          .includes(
            Buffer.from(order.customer_email).toString("hex").toUpperCase(),
          ),
      ),
  );
}
order.order_items.push({
  ...order.order_items[0],
  id: randomUUID(),
  product_slug: "other",
});
const regular = db.storage.from;
const customers = () => messages.filter((m) => m.to === order.customer_email);
history.length = messages.length = 0;
assert((await mocks.sendPaidOrderEmails(order)).customerEmailSent);
assert.deepEqual(
  customers().map((m) => m.attachments[0].filename),
  ["test.pdf", "other.pdf"],
);
assert(customers().every((m) => m.attachments.length === 1));
assert.equal(messages.length, 3);
order.order_items.push({
  ...order.order_items[0],
  id: randomUUID(),
  product_slug: "third",
  product_name: "Trzeci",
});
history.length = messages.length = 0;
const normalClient = mocks.getResendClient;
let fail = true;
const keys = [];
mocks.getResendClient = () => ({
  emails: {
    send: async (m, opts) => {
      if (m.to === order.customer_email) {
        keys.push(opts.idempotencyKey);
        if (fail && m.attachments[0].filename === "other.pdf")
          return { data: null, error: "rejected" };
      }
      return normalClient().emails.send(m);
    },
  },
});
assert.equal((await mocks.sendPaidOrderEmails(order)).customerEmailSent, false);
assert.equal(customers().length, 2);
fail = false;
assert(
  (await mocks.sendPaidOrderEmails({ ...order, admin_email_sent_at: "sent" }))
    .customerEmailSent,
);
assert.equal(keys[1], keys[3]);
assert.equal(new Set(keys).size, 3);
assert.deepEqual(
  customers().map((m) => m.attachments[0].filename),
  ["test.pdf", "third.pdf", "other.pdf"],
);
assert(
  (await mocks.sendPaidOrderEmails({ ...order, admin_email_sent_at: "sent" }))
    .customerEmailSent,
);
assert.equal(customers().length, 3);
assert(
  (
    await mocks.sendPaidOrderEmails(
      { ...order, admin_email_sent_at: "sent" },
      "repeat-1",
    )
  ).customerEmailSent,
);
assert.equal(customers().length, 6);
mocks.getResendClient = normalClient;
messages.length = 0;
order.order_items.pop();
db.storage.from = () => ({
  download: async (file) =>
    file === "other.pdf" ? { data: { size: 17000001 } } : regular().download(),
});
await mocks.sendPaidOrderEmails(order, "oversize");
assert.equal(customers().length, 2);
assert.equal(customers()[0].attachments.length, 1);
assert(!customers()[1].attachments);
assert.equal(customers()[1].text.match(/\/pobierz\//g).length, 1);
history.length = 0;
order.customer_email_sent_at = "2026-01-02";
messages.length = 0;
await mocks.sendPaidOrderEmails(order);
assert.equal(messages.length, 1);
assert.equal(messages[0].to, "admin@example.org");
order.customer_email_sent_at = null;
order.refund_total = 2;
await assert.rejects(mocks.sendPaidOrderEmails(order), /Missing downloads/);
console.log(
  "PASS: one email per book, partial retry, manual resend, oversized fallback, admin isolation, retries and refunds",
);

// Verify the signed webhook through PDF generation with no external requests.
const Stripe = require("stripe");
const stripe = new Stripe("sk_test_mock");
const previousEnv = process.env.VERCEL_ENV;
load("src/lib/stripe/env.ts");
process.env.VERCEL_ENV = "production";
process.env.STRIPE_SECRET_KEY = "sk_test_mock";
assert.equal(mocks.hasStripeCheckoutEnv(), false);
assert.throws(() => mocks.getStripeSecretKey());
process.env.STRIPE_SECRET_KEY = "rk_live_mock";
assert.equal(mocks.hasStripeCheckoutEnv(), true);
process.env.VERCEL_ENV = "preview";
assert.equal(mocks.hasStripeCheckoutEnv(), false);
process.env.STRIPE_SECRET_KEY = "sk_test_mock";
assert.equal(mocks.hasStripeCheckoutEnv(), true);
process.env.VERCEL_ENV = "production";
process.env.STRIPE_WEBHOOK_SECRET = randomUUID();
load("src/app/api/stripe/webhook/route.ts");
Object.assign(mocks, {
  hasSupabaseServiceEnv: () => true,
  getStripeClient: () => ({
    webhooks: stripe.webhooks,
    paymentIntents: {
      retrieve: async () => ({ payment_method: { type: "card" } }),
    },
  }),
  getStripeWebhookSecret: () => process.env.STRIPE_WEBHOOK_SECRET,
  recordConversionEvent: async () => {},
  buildSystemConversionIdentity: () => ({}),
  asJsonObject: (x) => x,
});
Object.assign(db, {
  neq() {
    return this;
  },
  is() {
    return this;
  },
  single() {
    return { data: { ...order } };
  },
  insert() {
    return {};
  },
  update(values) {
    Object.assign(order, values);
    return this;
  },
});
db.storage.from = regular;
order.order_items.pop();
Object.assign(order, {
  refund_total: 0,
  status: "new",
  paid_at: null,
  stripe_payment_intent_id: null,
});
messages.length = 0;
async function notify(
  amount,
  payment_status = "paid",
  store = "szczypta-ciepla",
  livemode = true,
) {
  const payload = JSON.stringify({
    type: "checkout.session.completed",
    livemode,
    data: {
      object: {
        object: "checkout.session",
        metadata: { store, order_id: order.id },
        id: "cs_test",
        payment_intent: "pi_test",
        amount_total: amount,
        currency: "pln",
        payment_status,
      },
    },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_WEBHOOK_SECRET,
  });
  return mocks.POST(
    new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      body: payload,
      headers: { "stripe-signature": signature },
    }),
  );
}
await notify(200, "paid", "szczypta-ciepla", false);
assert.equal(order.status, "new");
await notify(200, "unpaid");
await notify(200, "paid", "demo");
await assert.rejects(notify(300), /does not match/);
assert.equal(messages.length, 0);
await notify(200);
await notify(200);
assert.equal(order.status, "paid");
if (previousEnv === undefined) delete process.env.VERCEL_ENV;
else process.env.VERCEL_ENV = previousEnv;
assert.equal(messages.length, 2);
assert.equal(
  messages.filter(
    (m) => m.to === order.customer_email && m.attachments?.length === 1,
  ).length,
  1,
);
console.log(
  "PASS: signed checkout to PDF, unpaid, unrelated store, amount mismatch and replay",
);

load("src/app/api/admin/orders/[id]/refund/route.ts");
let calls = 0,
  cancels = 0;
const prior = [];
const refund = {
  id: "re_test",
  status: "pending",
  amount: 200,
  currency: "pln",
  metadata: { order_id: order.id },
};
Object.assign(order, {
  subtotal: 2,
  discount_total: 0,
  delivery_cost: 0,
  payment_method: "stripe",
});
Object.assign(mocks, {
  getAdminSession: async () => ({ status: "admin", userId: randomUUID() }),
  rejectCrossOriginRequest: () => null,
  rejectLargeRequest: () => null,
  createSupabaseServerClient: async () => db,
  getStripeClient: () => ({
    refunds: {
      list: async () => ({ data: prior }),
      create: async () => {
        calls++;
        prior.push(refund);
        return refund;
      },
    },
  }),
  sendRefundedOrderEmail: async () => false,
  notifyAdminError: async () => {},
});
db.rpc = () => ({
  single: () => {
    cancels++;
    return {};
  },
});
const checkRefund = () =>
  mocks.POST(new Request("http://localhost", { method: "POST", body: "{}" }), {
    params: Promise.resolve({ id: order.id }),
  });
assert.equal((await checkRefund()).status, 409);
assert.equal((await checkRefund()).status, 409);
assert.equal(cancels, 0);
assert.equal(calls, 1);
refund.status = "succeeded";
assert.equal((await checkRefund()).status, 200);
assert.equal(calls, 1);
assert.equal(cancels, 1);
console.log(
  "PASS: pending refund, retry without double charge and reconciliation",
);

load("src/app/newsletter.ts");
process.env.NEWSLETTER_ENABLED = "true";
process.env.MARKETING_UNSUBSCRIBE_SECRET = randomUUID();
process.env.RESEND_API_KEY = "test";
process.env.STORE_FROM_EMAIL = "shop@example.invalid";
let signup = null;
const used = new Set();
Object.assign(mocks, {
  z: require("zod").z,
  headers: async () => new Headers(),
  checkRateLimit: async (key, options) => {
    const allowed = options.limit !== 1 || !used.has(key);
    if (options.limit === 1) used.add(key);
    return { allowed };
  },
});
db.maybeSingle = () => ({ data: null });
db.upsert = (value) => {
  signup = value;
  return {};
};
const form = new FormData();
form.set("email", "reader@example.org");
form.set("accept", "on");
const waiting = await mocks.subscribe({}, form);
assert.ok(waiting.ticket);
assert.equal(signup, null);
form.set("code", messages.at(-1).text.match(/\d{6}/)[0]);
assert.ok((await mocks.subscribe(waiting, form)).done);
assert.equal(signup.email, "reader@example.org");
assert.equal(signup.is_active, true);
assert.equal((await mocks.subscribe(waiting, form)).done, false);
console.log("PASS: newsletter requires email confirmation, replay rejected");
