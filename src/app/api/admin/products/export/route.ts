import { getAdminSession } from "@/lib/supabase/admin";
import { getAdminProducts } from "@/lib/products";
import { workbook } from "@/lib/workbook";
export async function GET() {
  if ((await getAdminSession()).status !== "admin")
    return new Response(null, { status: 403 });
  const books = await getAdminProducts();
  return workbook(
    [
      [
        "sku",
        "slug",
        "nazwa",
        "kategoria",
        "cena",
        "cena_zakupu",
        "opis",
        "cechy",
        "aktywny",
        "is_bundle",
        "image_url",
        "compare_at_price",
        "tag",
      ],
      ...books.map((b) => [
        b.id,
        b.slug,
        b.name,
        b.category,
        b.price,
        b.purchasePrice ?? 0,
        b.description,
        b.features.join("\n"),
        String(b.isActive ?? true),
        String(b.isBundle ?? false),
        b.imageUrl ?? "",
        b.compareAtPrice ?? "",
        b.tag ?? "",
      ]),
    ],
    "E-booki",
    "szczypta-katalog.xlsx",
  );
}
