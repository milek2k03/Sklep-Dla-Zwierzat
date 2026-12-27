"use client";
import { requestBundlePrompt, useCartStore } from "@/lib/cart-store";
import { trackConversionEvent } from "@/lib/conversion-client";
import { useRouter } from "next/navigation";
import type { Product } from "@/types/product";
export function Buy({ book }: { book: Product }) {
  const cart = useCartStore(),
    router = useRouter();
  const added = cart.items.some((i) => i.product.slug === book.slug);
  return (
    <button
      className="cta"
      onClick={() => {
        if (!added) {
          cart.addItem(book, 1);
          trackConversionEvent({
            eventType: "add_to_cart",
            productSlug: book.slug,
            productName: book.name,
            amount: book.price,
            quantity: 1,
          });
        }
        requestBundlePrompt();
        router.push("/koszyk");
      }}
    >
      {added ? "Przejdź do koszyka" : "Dodaj do koszyka"}
    </button>
  );
}
