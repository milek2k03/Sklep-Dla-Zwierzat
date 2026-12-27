import type { Product } from "@/types/product";

export function canBuyBook(book: Product) {
  return (
    book.isActive !== false &&
    !!book.hasPdf &&
    !!book.imageUrl &&
    book.price > 0
  );
}

export function previewBook(b: Product) {
  return (
    process.env.NODE_ENV === "development" &&
    !!b.edition &&
    !!b.imageUrl &&
    !!b.hasPdf &&
    b.isActive !== false &&
    b.price === 0
  );
}
// One copy per title. Preview items never qualify for checkout.
export function getCartLimit(product: Product) {
  if (previewBook(product)) return 1;
  return canBuyBook(product) ? 1 : 0;
}

export function getAvailabilityLabel(product: Product) {
  return canBuyBook(product) ? null : "W przygotowaniu";
}

export function clampCartQuantity(product: Product, quantity: number) {
  const stock = getCartLimit(product);

  if (stock <= 0) {
    return 0;
  }

  if (!Number.isFinite(quantity)) {
    return 1;
  }

  return Math.min(Math.max(1, Math.floor(quantity)), stock);
}
