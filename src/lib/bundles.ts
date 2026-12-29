import type { Product } from "@/types/product";
import { canBuyBook } from "./inventory";

// Prices use integer grosze. The initial set applies only before the first CMS configuration.
export type Bundle = { title: string; price: number; slugs: string[] };
export const defaultSets: Bundle[] = [
  {
    title: "Kolekcja Szczypta Ciepła",
    price: 6990,
    slugs: ["na-co-dzien", "lekko-i-fit", "na-slodko"],
  },
];

export function bundleOffers(catalog: Product[], selected: Product[]) {
  const used = new Set<string>();
  const sets = catalog.some((b) => b.bundle !== undefined)
    ? Array.from(
        new Map(
          catalog.flatMap((b) =>
            b.bundle ? [[b.bundle.slugs.join("/"), b.bundle] as const] : [],
          ),
        ).values(),
      )
    : defaultSets;
  return sets.flatMap(({ title, price, slugs }) => {
    const books = catalog.filter(
      (b) => slugs.includes(b.slug) && canBuyBook(b),
    );
    if (books.length !== slugs.length || slugs.some((s) => used.has(s)))
      return [];
    const sum = (list: Product[]) =>
      list.reduce((n, b) => n + Math.round(b.price * 100), 0);
    const regular = sum(books);
    if (regular <= price) return [];
    slugs.forEach((s) => used.add(s));
    const missing = books.filter(
      (b) => !selected.some((item) => item.slug === b.slug),
    );
    return [
      {
        title,
        books,
        missing,
        regular,
        price,
        saving: regular - price,
        extra: price - regular + sum(missing),
      },
    ];
  });
}
export function bundleDiscount(selected: Product[]) {
  return (
    bundleOffers(selected, selected).reduce((n, b) => n + b.saving, 0) / 100
  );
}
