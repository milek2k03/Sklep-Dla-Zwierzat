import type { MetadataRoute } from "next";
import { getPublishedProducts } from "@/lib/products";

const siteUrl = (
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
).replace(/\/$/, "");

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getPublishedProducts({ fallback: true });
  const now = new Date();

  return [
    {
      url: siteUrl,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${siteUrl}/regulamin`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${siteUrl}/polityka-prywatnosci`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    ...products.map((product) => ({
      url: `${siteUrl}/produkt/${product.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      images: product.imageUrls?.length
        ? product.imageUrls.map((url) => new URL(url, siteUrl).href)
        : product.imageUrl
          ? [new URL(product.imageUrl, siteUrl).href]
          : undefined,
    })),
  ];
}
