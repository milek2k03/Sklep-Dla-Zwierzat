import { readPlan } from "./offer-storage";
import { applyPlan } from "./offer-plan";
import { cache } from "react";
import { getAdminSession } from "@/lib/supabase/admin";
import editions from "./editions.json";
import type { Product } from "@/types/product";
import { productCategories } from "@/lib/product-categories";
import { hasSupabaseBrowserEnv } from "@/lib/supabase/env";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import type { Database } from "@/types/supabase";

export { productCategories };

import { readBooks } from "./local-books";
import { products } from "./book-seed";
export { products };
import { localMode } from "./local-admin";
export const bestsellerProducts = products.slice(0, 6);

export const featuredProduct =
  products.find((product) => product.slug === "na-co-dzien") ?? products[0];

export function getProductBySlug(slug: string) {
  return products.find((product) => product.slug === slug);
}

type ProductRow = Omit<
  Database["public"]["Tables"]["products"]["Row"],
  "purchase_price" | "stock_quantity" | "updated_at" | "created_at"
> & { purchase_price?: number | null };
type ProductMapOptions = {
  includePurchasePrice?: boolean;
};

function mapProductRow(row: ProductRow, options?: ProductMapOptions): Product {
  const rowImageUrls = Array.isArray(row.image_urls) ? row.image_urls : [];
  const imageUrls =
    rowImageUrls.length > 0
      ? rowImageUrls
      : row.image_url
        ? [row.image_url]
        : [];

  const product: Product = {
    id: row.sku,
    edition: Object.hasOwn(editions, row.slug)
      ? editions[row.slug as keyof typeof editions]
      : undefined,
    slug: row.slug,
    name: row.name,
    price: Number(row.price),
    compareAtPrice:
      row.compare_at_price === null ? undefined : Number(row.compare_at_price),
    category: row.category,
    rating: Number(row.rating),
    reviewCount: row.review_count,
    description: row.description,
    tag: row.tag ?? undefined,
    features: row.features,
    isActive: row.is_active,
    isBundle: row.is_bundle,
    hasPdf: row.is_active && row.sku.startsWith("SC-"),
    imageUrl: imageUrls[0],
    imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
  };

  if (options?.includePurchasePrice) {
    product.purchasePrice = Number(row.purchase_price ?? 0);
  }

  return product;
}

function stripPurchasePrice(product: Product): Product {
  const publicProduct = { ...product };

  delete publicProduct.purchasePrice;

  return publicProduct;
}

function getFallbackProducts(includePurchasePrice: boolean) {
  return includePurchasePrice ? products : products.map(stripPurchasePrice);
}

export async function getProductCategories() {
  if (!hasSupabaseBrowserEnv() && !localMode()) {
    return productCategories;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("product_categories")
      .select("name")
      .order("name", { ascending: true });

    if (error || data.length === 0) {
      return productCategories;
    }

    const databaseCategories = data.map((category) => category.name);
    const orderedCategories = productCategories.filter(
      (category) =>
        category === "Wszystkie" || databaseCategories.includes(category),
    );
    const customCategories = databaseCategories.filter(
      (category) => !orderedCategories.includes(category),
    );

    return [...orderedCategories, ...customCategories];
  } catch {
    return productCategories;
  }
}

export async function getPublishedProducts(options?: {
  includeAdminTests?: boolean;
  fallback?: boolean;
  includePurchasePrice?: boolean;
}) {
  const [catalog, plan] = await Promise.all([
    loadCatalog(!!options?.includePurchasePrice, options?.fallback ?? true),
    readPlan().catch(() => null),
  ]);
  if (!plan) {
    console.error("Store offer plan unavailable");
    return [];
  }
  const showTests =
    process.env.NODE_ENV === "development" &&
    options?.includeAdminTests &&
    catalog.some((book) => book.id.startsWith("SC-TEST-")) &&
    (await getAdminSession()).status === "admin";
  return applyPlan(
    showTests
      ? catalog
      : catalog.filter((book) => !book.id.startsWith("SC-TEST-")),
    plan,
  );
}

// React shares this read only within one render. Checkout always reads fresh prices.
const loadCatalog = cache(
  async (
    includePurchasePrice: boolean,
    fallback: boolean,
  ): Promise<Product[]> => {
    if (localMode()) {
      const books = (await readBooks(products)).filter(
        (b) => b.isActive !== false,
      );
      return includePurchasePrice ? books : books.map(stripPurchasePrice);
    }
    const useFallback = process.env.NODE_ENV !== "production" && fallback;

    if (!hasSupabaseBrowserEnv()) {
      return useFallback ? getFallbackProducts(includePurchasePrice) : [];
    }

    try {
      const supabase = includePurchasePrice
        ? createSupabaseServiceClient()
        : await createSupabaseServerClient();
      const query = supabase.from("products");
      const { data, error } = await (
        includePurchasePrice
          ? query.select("*")
          : query.select(
              "sku,slug,name,price,compare_at_price,category,rating,review_count,description,tag,features,is_active,is_bundle,image_url,image_urls",
            )
      )
        .eq("is_active", true)
        .order("created_at", { ascending: true });

      if (error) {
        return useFallback ? getFallbackProducts(includePurchasePrice) : [];
      }

      return data
        .filter((row) => row.sku.startsWith("SC-"))
        .map((row) => mapProductRow(row, { includePurchasePrice }));
    } catch {
      return useFallback ? getFallbackProducts(includePurchasePrice) : [];
    }
  },
);

export async function getAdminProducts() {
  if (localMode())
    return (await readBooks(products)).map((b) => ({
      ...b,
      id: b.id.toUpperCase(),
      purchasePrice: b.purchasePrice ?? 0,
    }));
  if (!hasSupabaseBrowserEnv()) {
    return products;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      return products;
    }

    return data.map((row) =>
      mapProductRow(row, { includePurchasePrice: true }),
    );
  } catch {
    return products;
  }
}

export async function getPublishedProductBySlug(slug: string) {
  const catalog = await getPublishedProducts();

  return catalog.find((product) => product.slug === slug);
}

export async function getBestsellerProducts() {
  const catalog = await getPublishedProducts();

  return catalog.slice(0, 6);
}

export async function getFeaturedProduct() {
  const catalog = await getPublishedProducts();

  return (
    catalog.find((product) => product.slug === "na-co-dzien") ?? catalog[0]
  );
}
