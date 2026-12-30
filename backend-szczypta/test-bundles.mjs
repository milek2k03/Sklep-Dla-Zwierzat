import ts from "typescript";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const modules = { "@/lib/products": { products: [] } };
for (const name of [
  "inventory",
  "discounts",
  "bundles",
  "offer-plan",
  "order-server",
]) {
  const source = readFileSync("src/lib/" + name + ".ts", "utf8");
  const out = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const api = {};
  new Function("exports", "require", out)(
    api,
    (key) => modules[key] ?? require(key),
  );
  modules["./" + name] = modules["@/lib/" + name] = api;
}
const books = ["na-co-dzien", "lekko-i-fit", "na-slodko", "wielkanoc"].map(
  (slug, i) => ({
    slug,
    price: [29.9, 34.9, 24.9, 18][i],
    hasPdf: true,
    imageUrl: "cover.webp",
    isActive: true,
  }),
);
const order = (...ids) =>
  modules["./order-server"].buildVerifiedOrder(
    {
      email: "test@example.org",
      fullName: "Test Test",
      items: ids.map((i) => ({ slug: books[i].slug, quantity: 1, price: 1 })),
    },
    "TEST",
    books,
  );
assert.equal(order(0, 1).total, 64.8);
assert.equal(
  modules["./bundles"].bundleOffers(books, books.slice(0, 2))[0].extra,
  510,
);
assert.equal(order(1, 2, 0).total, 69.9);
assert.equal(order(0, 1, 2, 3).total, 87.9);
assert.equal(order(0, 1, 3).discountTotal, 0);
assert.throws(() => order(0, 0, 1, 2));
const { planSchema, applyPlan, initialPlan } = modules["./offer-plan"];
const rankedPlan = planSchema.parse({ ...initialPlan, rankedPrices: true });
const ranked = applyPlan(
  [...books.slice(0, 3), { ...books[3], hasPdf: false }],
  rankedPlan,
);
assert.deepEqual(
  ranked.map((b) => b.price),
  [2, 3, 1, 18],
);
assert.equal(modules["./bundles"].bundleOffers(ranked, ranked).length, 0);
const rankedOrder = modules["./order-server"].buildVerifiedOrder(
  {
    email: "test@example.org",
    fullName: "Test Test",
    items: ranked
      .slice(0, 3)
      .map((b) => ({ slug: b.slug, quantity: 1, price: 99 })),
  },
  "TEST",
  ranked,
);
assert.equal(rankedOrder.total, 6);
assert.deepEqual(
  applyPlan(books, initialPlan).map((b) => b.price),
  [29.9, 34.9, 24.9, 18],
);
assert.deepEqual(
  applyPlan(books, rankedPlan).map((b) => b.price),
  [3, 4, 2, 1],
);
console.log(
  "PASS: ranked prices, unavailable books, cart total and restored catalog",
);
const seasonal = {
  title: "Wiosna",
  price: 3900,
  slugs: ["na-co-dzien", "wielkanoc"],
  from: "2027-03-01",
  to: "2027-04-04",
};
const plan = planSchema.parse({
  releases: [{ slug: "wielkanoc", from: "2027-03-01", to: "2027-04-05" }],
  bundles: [seasonal],
});
const scheduled = (date) => applyPlan(books, plan, new Date(date));
const saving = (date) => modules["./bundles"].bundleDiscount(scheduled(date));
assert.equal(scheduled("2027-02-28T22:59Z").length, 3);
assert.equal(saving("2027-02-28T22:59Z"), 0);
assert.equal(saving("2027-02-28T23:00Z"), 8.9);
assert.equal(saving("2027-04-04T21:59Z"), 8.9);
assert.equal(saving("2027-04-04T22:00Z"), 0);
assert.equal(scheduled("2027-04-05T22:00Z").length, 3);
assert.equal(
  planSchema.safeParse({ ...plan, bundles: [seasonal, seasonal] }).success,
  false,
);
assert.equal(
  modules["./bundles"].bundleDiscount(
    applyPlan(books, { releases: [], bundles: [] }),
  ),
  0,
);
console.log(
  "PASS: Warsaw calendar, scheduled bundles, overlapping titles and disabled offers",
);
books[2].price = 2;
assert.equal(order(0, 1, 2).total, 66.8);
console.log(
  "PASS: bundle totals, seasonal exclusions, duplicates and price changes",
);
