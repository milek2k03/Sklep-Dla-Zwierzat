import { bundleDiscount } from "./bundles";
import { z } from "zod";

import {
  applyDiscountToItems,
  normalizeDiscountCode,
  type DiscountCodeRow,
} from "@/lib/discounts";
import { getCartLimit } from "@/lib/inventory";
import { getProductBySlug, products } from "@/lib/products";
import type { CartItem } from "@/types/cart";
import type { LocalOrder } from "@/types/order";
import type { Product } from "@/types/product";

export const orderRequestSchema = z
  .object({
    fullName: z.string().min(3).max(120),
    email: z.string().email().max(180),
    notes: z.string().max(1000).optional(),
    discountCode: z.string().max(40).optional(),
    conversion: z
      .object({
        visitorId: z.string().trim().min(4).max(120),
        sessionId: z.string().trim().min(4).max(120),
      })
      .optional()
      .nullable(),
    expectedTotal: z.number().int().positive().optional(),
    termsAccepted: z.literal(true),
    marketingConsent: z.boolean().default(false),
    items: z
      .array(
        z.object({
          slug: z.string().min(1).max(120),
          quantity: z.number().int().min(1).max(1),
        }),
      )
      .min(1)
      .max(50),
  })
  .refine(
    (data) =>
      new Set(data.items.map((item) => item.slug)).size === data.items.length,
  );

export type OrderRequest = z.infer<typeof orderRequestSchema>;

export class UnknownOrderProductsError extends Error {
  readonly slugs: string[];

  constructor(slugs: string[]) {
    super("UNKNOWN_ORDER_PRODUCTS");
    this.name = "UnknownOrderProductsError";
    this.slugs = slugs;
  }
}

export class InsufficientOrderStockError extends Error {
  readonly items: Array<{
    slug: string;
    requested: number;
    available: number;
  }>;

  constructor(
    items: Array<{ slug: string; requested: number; available: number }>,
  ) {
    super("INSUFFICIENT_ORDER_STOCK");
    this.name = "InsufficientOrderStockError";
    this.items = items;
  }
}

export function buildVerifiedOrder(
  input: OrderRequest,
  orderNumber: string,
  productCatalog: Product[] = products,
  discount: DiscountCodeRow | null = null,
): LocalOrder {
  const canUseStaticFallback = productCatalog === products;
  const missingSlugs = new Set<string>();
  const items = input.items.reduce<CartItem[]>((acc, requestedItem) => {
    const product =
      productCatalog.find(
        (catalogProduct) => catalogProduct.slug === requestedItem.slug,
      ) ??
      (canUseStaticFallback ? getProductBySlug(requestedItem.slug) : undefined);

    if (!product || product.price <= 0) {
      missingSlugs.add(requestedItem.slug);
      return acc;
    }

    const existingItem = acc.find((item) => item.product.slug === product.slug);

    if (existingItem) {
      existingItem.quantity += requestedItem.quantity;
      return acc;
    }

    acc.push({
      product,
      quantity: requestedItem.quantity,
    });

    return acc;
  }, []);

  if (missingSlugs.size > 0) {
    throw new UnknownOrderProductsError([...missingSlugs]);
  }

  if (items.length === 0) {
    throw new Error("ORDER_HAS_NO_VALID_ITEMS");
  }

  const insufficientItems = items
    .map((item) => ({
      slug: item.product.slug,
      requested: item.quantity,
      available: getCartLimit(item.product),
    }))
    .filter((item) => item.requested > item.available);

  if (insufficientItems.length > 0) {
    throw new InsufficientOrderStockError(insufficientItems);
  }

  const subtotal = roundMoney(
    items.reduce(
      (total, item) => total + item.product.price * item.quantity,
      0,
    ),
  );
  const savings = bundleDiscount(items.map((i) => i.product));
  const appliedDiscount =
    !savings && input.discountCode
      ? applyDiscountToItems(discount, items)
      : null;
  const discountTotal = appliedDiscount?.total ?? savings;
  const discountedSubtotal = roundMoney(Math.max(0, subtotal - discountTotal));
  const total = roundMoney(discountedSubtotal);
  return {
    id: orderNumber,
    createdAt: new Date().toISOString(),
    customer: {
      fullName: input.fullName,
      email: input.email.trim().toLowerCase(),
      phone: "",
      address: "",
      country: "",
      notes: input.notes?.trim() || undefined,
    },
    deliveryMethod: "pdf",
    deliveryCost: 0,
    subtotal,
    discountCode: savings
      ? undefined
      : (appliedDiscount?.code ?? normalizeDiscountCode(input.discountCode)),
    discountPercent: appliedDiscount?.percent,
    discountTotal,
    total,
    items,
  };
}

export function createOrderNumber() {
  const timestampPart = Date.now().toString(36).toUpperCase();
  const randomPart = globalThis.crypto?.randomUUID
    ? globalThis.crypto
        .randomUUID()
        .replaceAll("-", "")
        .slice(0, 8)
        .toUpperCase()
    : Math.random().toString(36).slice(2, 10).toUpperCase();

  return `SC-${timestampPart}-${randomPart}`;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
