"use client";
import { useRouter } from "next/navigation";
import { useCartHydrated, useCartStore } from "@/lib/cart-store";
import type { bundleOffers } from "@/lib/bundles";
import { formatPrice } from "@/lib/format";
import { Cover } from "./ProductCard";

export function BundlePanel({
  offer,
  home = false,
  onAdded,
}: {
  offer: ReturnType<typeof bundleOffers>[number];
  home?: boolean;
  onAdded?: () => void;
}) {
  const { title, books, missing, regular, price, saving, extra } = offer;
  const cart = useCartStore(),
    ready = useCartHydrated(),
    router = useRouter();
  const partial = missing.length < books.length;
  const sum = (key: "pages" | "recipes" | "lists") =>
    books.reduce((n, b) => n + (b.edition?.[key] ?? 0), 0);
  function add() {
    for (const b of missing)
      if (!cart.items.some((i) => i.product.slug === b.slug))
        cart.addItem(b, 1);
    onAdded?.();
    if (home) router.push("/koszyk");
  }
  return (
    <aside className="collection">
      <div className="collection-art">
        {missing.map((b) => (
          <Cover key={b.slug} book={b} />
        ))}
      </div>
      <div>
        <strong className="collection-label">
          {partial ? "A może cały pakiet?" : "Pakiet e-booków"}
        </strong>
        <h3>
          {partial
            ? "Dodaj " +
              new Intl.ListFormat("pl").format(
                missing.map((b) => "„" + b.name + "”"),
              )
            : title}
        </h3>
        {!partial && books.every((b) => b.edition) && (
          <div>
            {sum("recipes")} przepisów · {sum("pages")} stron · {sum("lists")}{" "}
            list zakupów
          </div>
        )}
        <div className="collection-price">
          Cały pakiet <b>{formatPrice(price / 100)}</b>{" "}
          <s>{formatPrice(regular / 100)}</s>
        </div>
        <div className="collection-save">
          Oszczędzasz {formatPrice(saving / 100)} (
          {Math.round((100 * saving) / regular)}%) względem zakupu osobno.
        </div>
        <button type="button" className="cta" disabled={!ready} onClick={add}>
          {partial
            ? "Uzupełnij pakiet" +
              (extra > 0 ? " za " + formatPrice(extra / 100) : "")
            : "Dodaj pakiet do koszyka"}
        </button>
      </div>
    </aside>
  );
}
