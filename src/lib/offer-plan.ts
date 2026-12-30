import { z } from "zod";
import { canBuyBook } from "./inventory";
import { defaultSets } from "./bundles";
import type { Product } from "@/types/product";
const date = z.union([z.literal(""), z.iso.date()]);
const period = z.object({ from: date, to: date });
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(120);
export const planSchema = z
  .object({
    rankedPrices: z.boolean().optional(),
    releases: z.array(period.extend({ slug })),
    bundles: z.array(
      period.extend({
        title: z.string().trim().min(1).max(90),
        price: z.number().int().positive().max(9999999),
        slugs: z.array(slug).min(2).max(50),
      }),
    ),
  })
  .refine(
    (p) =>
      [...p.releases, ...p.bundles].every(
        (w) => !w.from || !w.to || w.from <= w.to,
      ),
    "Data końcowa musi przypadać w dniu rozpoczęcia lub później.",
  )
  .refine(
    (p) =>
      new Set(p.releases.map((r) => r.slug)).size === p.releases.length &&
      p.bundles.every(
        (b, i) =>
          new Set(b.slugs).size === b.slugs.length &&
          !p.bundles
            .slice(0, i)
            .some(
              (a) =>
                a.slugs.some((s) => b.slugs.includes(s)) &&
                (!a.to || !b.from || a.to >= b.from) &&
                (!b.to || !a.from || b.to >= a.from),
            ),
      ),
    "Ten sam tom nie może należeć do dwóch pakietów w tym samym czasie.",
  );
export type Plan = z.infer<typeof planSchema>;
export const initialPlan: Plan = {
  releases: [],
  bundles: defaultSets.map((b) => ({ ...b, from: "", to: "" })),
};
export function applyPlan(books: Product[], plan: Plan, now = new Date()) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Warsaw",
  }).format(now);
  const active = (w: z.infer<typeof period>) =>
    (!w.from || today >= w.from) && (!w.to || today <= w.to);
  const visible = books.filter(
    (b) => !plan.releases.some((r) => r.slug === b.slug && !active(r)),
  );
  if (plan.rankedPrices) {
    const prices = new Map(
      visible
        .filter(canBuyBook)
        .sort((a, b) => a.price - b.price || a.slug.localeCompare(b.slug))
        .map((book, index) => [book.slug, index + 1] as const),
    );
    return visible.map((book) => ({
      ...book,
      price: prices.get(book.slug) ?? book.price,
      rankedPrice: prices.has(book.slug),
      compareAtPrice: undefined,
      bundle: null,
    }));
  }
  const deals = plan.bundles.filter(
    (b) =>
      active(b) &&
      b.slugs.every((s) => visible.some((book) => book.slug === s)),
  );
  return visible.map((book) => {
    const deal = deals.find((b) => b.slugs.includes(book.slug));
    return {
      ...book,
      bundle: deal
        ? { title: deal.title, price: deal.price, slugs: deal.slugs }
        : null,
    };
  });
}
