import ts from "typescript";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const modules = { "@/lib/products": { products: [] } };
for (const name of ["inventory", "discounts", "bundles", "order-server"]) {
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
books[2].price = 2;
assert.equal(order(0, 1, 2).total, 66.8);
console.log(
  "PASS: bundle totals, seasonal exclusions, duplicates and price changes",
);
