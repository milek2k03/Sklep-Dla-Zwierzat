"use server";
import { localMode } from "@/lib/local-admin";
import { privateFolder, folder } from "@/lib/local-books";
import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getAdminProducts } from "@/lib/products";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/supabase/admin";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";
import type { ProductCategory } from "@/types/product";
import type { Database } from "@/types/supabase";

type ProductInsert = Database["public"]["Tables"]["products"]["Insert"];
type ProductUpdate = Database["public"]["Tables"]["products"]["Update"];
type SupabaseServerClient = Awaited<
  ReturnType<typeof createSupabaseServerClient>
>;
const MAX_PRODUCT_IMAGES = 5;
const MAX_PRODUCT_IMAGE_SIZE = 2 * 1024 * 1024;
const PRODUCT_SKU_LENGTH = 10;
const PRODUCT_SKU_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const PRODUCT_SKU_MAX_GENERATION_ATTEMPTS = 12;

export async function createProductAction(formData: FormData) {
  await requireAdmin();

  const product = await parseProductFormOrRedirect(formData);
  const supabase = await createSupabaseServerClient();
  let lastErrorMessage = "";

  for (
    let attempt = 0;
    attempt < PRODUCT_SKU_MAX_GENERATION_ATTEMPTS;
    attempt += 1
  ) {
    product.sku = await createUniqueProductSku(supabase);
    const { error } = await supabase.from("products").insert(product);

    if (!error) {
      revalidateProductPaths(product.slug);
      redirect("/admin/products?saved=1");
    }

    lastErrorMessage = error.message;

    if (!isProductSkuCollision(error)) {
      redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
    }
  }

  redirect(
    `/admin/products?error=${encodeURIComponent(
      lastErrorMessage || "Nie udało się wygenerować unikalnego ID produktu.",
    )}`,
  );
}

export async function updateProductAction(formData: FormData) {
  await requireAdmin();

  const originalSku = getRequiredString(formData, "originalSku").toUpperCase();
  const product = await parseProductFormOrRedirect(formData);
  product.sku = originalSku;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("products")
    .update(product as ProductUpdate)
    .eq("sku", originalSku);

  if (error) {
    redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
  }

  revalidateProductPaths(product.slug);
  redirect("/admin/products?saved=1");
}

export async function deleteProductAction(formData: FormData) {
  await requireAdmin();

  const sku = getRequiredString(formData, "sku").toUpperCase();
  const supabase = await createSupabaseServerClient();
  const { data: product, error: readError } = await supabase
    .from("products")
    .select("slug")
    .eq("sku", sku)
    .maybeSingle();

  if (readError) {
    redirect(`/admin/products?error=${encodeURIComponent(readError.message)}`);
  }

  const { error } = await supabase.from("products").delete().eq("sku", sku);

  if (error) {
    redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
  }

  revalidateProductPaths(product?.slug ?? "");
  redirect("/admin/products?saved=1");
}

export async function createCategoryAction(formData: FormData) {
  await requireAdmin();

  const name = getRequiredString(formData, "categoryName");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("product_categories").insert({ name });

  if (error) {
    redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
  }

  revalidateProductPaths("");
  redirect("/admin/products?saved=1");
}

export async function deleteCategoryAction(formData: FormData) {
  await requireAdmin();

  const name = getRequiredString(formData, "categoryName");
  const supabase = await createSupabaseServerClient();
  const { count, error: countError } = await supabase
    .from("products")
    .select("sku", { count: "exact", head: true })
    .eq("category", name);

  if (countError) {
    redirect(`/admin/products?error=${encodeURIComponent(countError.message)}`);
  }

  if ((count ?? 0) > 0) {
    redirect(
      `/admin/products?error=${encodeURIComponent(
        `Nie można usunąć kategorii "${name}", bo ma przypisane produkty.`,
      )}`,
    );
  }

  const { error } = await supabase
    .from("product_categories")
    .delete()
    .eq("name", name);

  if (error) {
    redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
  }

  revalidateProductPaths("");
  redirect("/admin/products?saved=1");
}

export async function importProductsAction(formData: FormData) {
  await requireAdmin();

  const file = formData.get("productsFile");

  if (!(file instanceof File) || file.size === 0) {
    redirect("/admin/products?error=Nie wybrano pliku CSV lub XLSX.");
  }

  let products: ProductInsert[];
  try {
    const rows = file.name.toLowerCase().endsWith(".xlsx")
      ? await (await import("@/lib/workbook")).productRows(file)
      : parseCsv(await file.text());
    const current = await getAdminProducts();
    products = rows.map((row) => {
      const item = parseImportedProduct(row);
      if (!item || item.price < 0 || !item.slug)
        throw Error("Sprawdź nazwę, kategorię i cenę każdego produktu.");
      const old = current.find(
        (b) => b.id === item.sku || (!item.sku && b.slug === item.slug),
      );
      if (old) {
        if (item.slug !== old.slug)
          throw Error("Nie zmieniaj identyfikatora URL istniejącego e-booka.");
        item.sku = old.id;
        if (old.imageUrls?.length) {
          item.image_urls = [
            item.image_url || old.imageUrls[0],
            ...old.imageUrls.slice(1),
          ];
          item.image_url = item.image_urls[0];
        }
      } else if (item.sku && !item.sku.startsWith("SC-"))
        item.sku = "SC-" + item.sku;
      if (!localMode() && !old) item.is_active = false;
      return item;
    });
  } catch (error) {
    redirect(
      "/admin/products?error=" + encodeURIComponent(getErrorMessage(error)),
    );
  }

  if (products.length === 0) {
    redirect(
      "/admin/products?error=Nie znaleziono poprawnych produktów w pliku.",
    );
  }

  const categories = [...new Set(products.map((product) => product.category))];
  const supabase = await createSupabaseServerClient();
  await supabase.from("product_categories").upsert(
    categories.map((name) => ({ name })),
    { onConflict: "name" },
  );

  const productsWithSku = products.filter((product) => product.sku);
  const productsWithoutSku = products.filter((product) => !product.sku);

  if (productsWithSku.length > 0) {
    const { error } = await supabase
      .from("products")
      .upsert(productsWithSku, { onConflict: "sku" });

    if (error) {
      redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
    }
  }

  if (productsWithoutSku.length > 0) {
    const reservedSkus = new Set(
      productsWithSku
        .map((product) => product.sku)
        .filter((sku): sku is string => Boolean(sku)),
    );

    for (const product of productsWithoutSku) {
      product.sku = await createUniqueProductSku(supabase, reservedSkus);
    }

    const { error } = await supabase
      .from("products")
      .insert(productsWithoutSku);

    if (error) {
      redirect(`/admin/products?error=${encodeURIComponent(error.message)}`);
    }
  }

  revalidateProductPaths("");
  redirect("/admin/products?saved=1");
}

async function requireAdmin() {
  const adminSession = await getAdminSession();

  if (adminSession.status !== "admin") {
    redirect("/admin/login");
  }
}

async function parseProductForm(formData: FormData): Promise<ProductInsert> {
  const name = getRequiredString(formData, "name");
  const slug = normalizeSlug(getOptionalString(formData, "slug") || name);
  const category = getRequiredString(formData, "category") as ProductCategory;
  const sku = getOptionalString(formData, "sku").toUpperCase();
  const existingImageUrls = getExistingImageUrls(formData);
  const uploadedImageUrls = await uploadProductImages([
    ...formData.getAll("images"),
    ...formData.getAll("image"),
  ]);
  const imageUrls =
    uploadedImageUrls.length > 0 ? uploadedImageUrls : existingImageUrls;
  const price = getRequiredNumber(formData, "price");
  const purchasePrice = getRequiredNumber(formData, "purchasePrice");
  const compareAtPrice = getOptionalNumber(formData, "compareAtPrice");

  const product: ProductInsert = {
    ...(sku ? { sku } : {}),
    slug,
    name,
    price,
    purchase_price: purchasePrice,
    compare_at_price: compareAtPrice,
    category,
    rating: getOptionalNumber(formData, "rating") ?? 0,
    review_count: Math.floor(getOptionalNumber(formData, "reviewCount") ?? 0),
    description: getRequiredString(formData, "description"),
    tag: getOptionalString(formData, "tag"),
    features: getFeatures(formData),
    is_active: formData.get("isActive") === "on",
    is_bundle: formData.get("isBundle") === "on",
  };

  validateProductPrices({
    price,
    purchasePrice,
    compareAtPrice,
  });

  if (imageUrls.length > 0) {
    product.image_url = imageUrls[0];
    product.image_urls = imageUrls;
  }

  const file = formData.get("ebook");
  if (localMode()) {
    if (!/^[a-z0-9-]+$/.test(slug)) throw Error("Nieprawidłowy adres e-booka.");
    const all = await getAdminProducts();
    if (all.some((b) => b.slug === slug && b.id !== sku))
      throw Error("Ten adres jest zajęty.");
    if (sku && all.some((b) => b.id === sku && b.slug !== slug))
      throw Error("Adres istniejącego PDF jest stały.");
    if (file instanceof File && file.size) {
      const bytes = Buffer.from(await file.arrayBuffer());
      if (
        bytes.subarray(0, 5).toString() !== "%PDF-" ||
        !bytes.subarray(-2048).includes("%%EOF")
      )
        throw Error("Niepoprawny PDF");
      await mkdir(folder, { recursive: true });
      const dest = path.join(privateFolder, slug + ".pdf");
      await writeFile(dest + ".tmp", bytes);
      await rename(dest + ".tmp", dest);
    }
    return product;
  }
  if (file instanceof File && file.size) {
    const bytes = Buffer.from(await file.arrayBuffer());
    if (
      bytes.subarray(0, 5).toString() !== "%PDF-" ||
      !bytes.subarray(-2048).includes("%%EOF")
    )
      throw Error("Niepoprawny PDF");
    const storage = createSupabaseServiceClient().storage.from("ebooks");
    const { error } = await storage.upload(slug + ".pdf", bytes, {
      contentType: "application/pdf",
      upsert: !!sku,
    });
    if (error) throw error;
  }
  if (product.is_active) {
    const { data } = await createSupabaseServiceClient()
      .storage.from("ebooks")
      .exists(slug + ".pdf");
    if (!data || !imageUrls.length || !price)
      throw Error("Dodaj PDF, okładkę i cenę.");
  }
  return product;
}

async function parseProductFormOrRedirect(formData: FormData) {
  try {
    return await parseProductForm(formData);
  } catch (error) {
    redirect(
      `/admin/products?error=${encodeURIComponent(getErrorMessage(error))}`,
    );
  }
}

function revalidateProductPaths(slug: string) {
  revalidatePath("/");
  revalidatePath("/produkty");
  revalidatePath(`/produkt/${slug}`);
  revalidatePath("/admin/products");
}

async function uploadProductImages(values: FormDataEntryValue[]) {
  const files = values.filter((value): value is File => {
    return value instanceof File && value.size > 0;
  });

  if (files.length === 0) {
    return [];
  }

  if (files.length > MAX_PRODUCT_IMAGES) {
    throw new Error("Możesz wgrać maksymalnie 5 zdjęć produktu.");
  }

  if (localMode()) {
    await mkdir(folder, { recursive: true });
    return Promise.all(
      files.map(async (file) => {
        const id = crypto.randomUUID() + ".webp";
        const image = sharp(Buffer.from(await file.arrayBuffer()), {
          limitInputPixels: 45000000,
        });
        if (!["webp", "jpeg", "png"].includes((await image.metadata()).format))
          throw Error("Niepoprawny obraz");
        await image
          .rotate()
          .resize({ width: 1800, withoutEnlargement: true })
          .webp({ quality: 92 })
          .toFile(path.join(folder, id));
        return "/api/cms/" + id;
      }),
    );
  }
  const supabase = createSupabaseServiceClient();
  const imageUrls: string[] = [];

  for (const file of files) {
    const isWebp =
      file.type === "image/webp" || file.name.toLowerCase().endsWith(".webp");

    if (!isWebp) {
      throw new Error("Zdjęcia produktu muszą być w formacie WebP.");
    }

    if (file.size > MAX_PRODUCT_IMAGE_SIZE) {
      throw new Error("Jedno zdjęcie produktu może mieć maksymalnie 2 MB.");
    }

    const path = `${new Date().getFullYear()}/${globalThis.crypto.randomUUID()}.webp`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, file, {
        contentType: "image/webp",
        upsert: false,
      });

    if (error) {
      throw new Error(`Nie udało się wgrać zdjęcia: ${error.message}`);
    }

    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    imageUrls.push(data.publicUrl);
  }

  return imageUrls;
}

function getExistingImageUrls(formData: FormData) {
  return formData
    .getAll("existingImageUrls")
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 5);
}

function parseImportedProduct(row: Record<string, unknown>) {
  const name = getImportedString(row, ["name", "nazwa", "product_name"]);
  const price = getImportedNumber(row, ["price", "cena"]);
  const category = getImportedString(row, [
    "category",
    "kategoria",
    "kolekcja",
  ]);

  if (!name || price === null || !category) {
    return null;
  }

  const sku = getImportedString(row, ["sku", "id"]);
  const slug = normalizeSlug(getImportedString(row, ["slug"]) || name);
  const compareAtPrice = getImportedNumber(row, [
    "compare_at_price",
    "compareAtPrice",
    "cena_przekreslona",
  ]);
  const purchasePrice =
    getImportedNumber(row, [
      "purchase_price",
      "purchasePrice",
      "cena_zakupu",
      "koszt_zakupu",
      "koszt",
      "cost",
    ]) ?? 0;

  const imageUrl =
    getImportedString(row, ["image_url", "zdjecie", "image"]) || null;

  const product = {
    ...(sku ? { sku: sku.toUpperCase() } : {}),
    slug,
    name,
    price,
    purchase_price: purchasePrice,
    compare_at_price: compareAtPrice,
    category,
    rating: getImportedNumber(row, ["rating", "ocena"]) ?? 0,
    review_count: getImportedInteger(row, ["review_count", "opinie"]) ?? 0,
    description: getImportedString(row, ["description", "opis"]) || name,
    tag: getImportedString(row, ["tag", "etykieta"]) || null,
    features: splitFeatures(getImportedString(row, ["features", "cechy"])),
    image_url: imageUrl,
    image_urls: imageUrl ? [imageUrl] : [],
    is_active: getImportedBoolean(row, ["is_active", "aktywny"], true),
    is_bundle: getImportedBoolean(row, ["is_bundle", "zestaw"], false),
  } satisfies ProductInsert;

  validateProductPrices({
    price,
    purchasePrice,
    compareAtPrice,
  });

  return product;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Nieznany błąd.";
}

function validateProductPrices({
  compareAtPrice,
  price,
  purchasePrice,
}: {
  compareAtPrice?: number | null;
  price: number;
  purchasePrice: number;
}) {
  if (purchasePrice > price) {
    throw new Error("Cena zakupu nie może być większa niż cena sprzedaży.");
  }

  if (price < purchasePrice) {
    throw new Error("Cena sprzedaży nie może być niższa niż cena zakupu.");
  }

  if (compareAtPrice === null || compareAtPrice === undefined) {
    return;
  }

  if (compareAtPrice <= price) {
    throw new Error("Cena przekreślona musi być większa niż cena sprzedaży.");
  }

  if (compareAtPrice < purchasePrice) {
    throw new Error("Cena przekreślona nie może być niższa niż cena zakupu.");
  }
}

function getRequiredString(formData: FormData, key: string) {
  const value = getOptionalString(formData, key);

  if (!value) {
    throw new Error(`Pole ${key} jest wymagane.`);
  }

  return value;
}

function getOptionalString(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value.trim() : "";
}

function getRequiredNumber(formData: FormData, key: string) {
  const value = getOptionalNumber(formData, key);

  if (value === null) {
    throw new Error(`Pole ${key} musi być liczbą.`);
  }

  return value;
}

function getOptionalNumber(formData: FormData, key: string) {
  const value = getOptionalString(formData, key).replace(",", ".");

  if (!value) {
    return null;
  }

  const numberValue = Number(value);

  if (!Number.isFinite(numberValue)) {
    throw new Error(`Pole ${key} musi być liczbą.`);
  }

  return Math.round(numberValue * 100) / 100;
}

function getFeatures(formData: FormData) {
  return splitFeatures(getOptionalString(formData, "features"));
}

function splitFeatures(value: string) {
  return value
    .split(/\n|;/)
    .map((feature) => feature.trim())
    .filter(Boolean);
}

function normalizeSlug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

async function createUniqueProductSku(
  supabase: SupabaseServerClient,
  reservedSkus = new Set<string>(),
) {
  for (
    let attempt = 0;
    attempt < PRODUCT_SKU_MAX_GENERATION_ATTEMPTS;
    attempt += 1
  ) {
    const sku = "SC-" + createRandomProductSku();

    if (reservedSkus.has(sku)) {
      continue;
    }

    const { data, error } = await supabase
      .from("products")
      .select("sku")
      .eq("sku", sku)
      .maybeSingle();

    if (error) {
      throw new Error(`Nie udało się sprawdzić ID produktu: ${error.message}`);
    }

    if (!data) {
      reservedSkus.add(sku);
      return sku;
    }
  }

  throw new Error("Nie udało się wygenerować unikalnego ID produktu.");
}

function createRandomProductSku() {
  const bytes = new Uint8Array(PRODUCT_SKU_LENGTH);
  globalThis.crypto.getRandomValues(bytes);

  return Array.from(bytes, (byte) => {
    return PRODUCT_SKU_ALPHABET[byte % PRODUCT_SKU_ALPHABET.length];
  }).join("");
}

function isProductSkuCollision(error: { code?: string; message?: string }) {
  return (
    error.code === "23505" &&
    Boolean(error.message?.toLowerCase().includes("products"))
  );
}

function getImportedString(row: Record<string, unknown>, keys: string[]) {
  const normalizedRow = Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key.trim().toLowerCase(),
      value,
    ]),
  );
  const value = keys
    .map((key) => normalizedRow[key.toLowerCase()])
    .find((candidate) => candidate !== undefined && String(candidate).trim());

  return value === undefined ? "" : String(value).trim();
}

function getImportedNumber(row: Record<string, unknown>, keys: string[]) {
  const value = getImportedString(row, keys).replace(",", ".");

  if (!value) {
    return null;
  }

  const numberValue = Number(value);

  return Number.isFinite(numberValue)
    ? Math.round(numberValue * 100) / 100
    : null;
}

function getImportedInteger(row: Record<string, unknown>, keys: string[]) {
  const value = getImportedNumber(row, keys);

  return value === null ? null : Math.max(0, Math.floor(value));
}

function getImportedBoolean(
  row: Record<string, unknown>,
  keys: string[],
  fallback: boolean,
) {
  const value = getImportedString(row, keys).toLowerCase();

  if (!value) {
    return fallback;
  }

  return ["1", "true", "tak", "yes", "y"].includes(value);
}

function parseCsv(source: string) {
  const text = source.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let isQuoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const nextChar = text[index + 1];

    if (char === '"') {
      if (isQuoted && nextChar === '"') {
        cell += '"';
        index += 1;
      } else {
        isQuoted = !isQuoted;
      }
      continue;
    }

    if (!isQuoted && char === delimiter) {
      row.push(cell);
      cell = "";
      continue;
    }

    if (!isQuoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  if (cell || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const [headers = [], ...dataRows] = rows.filter((csvRow) =>
    csvRow.some((value) => value.trim()),
  );
  const normalizedHeaders = headers.map((header) => header.trim());

  return dataRows.map((csvRow) =>
    Object.fromEntries(
      normalizedHeaders.map((header, index) => [header, csvRow[index] ?? ""]),
    ),
  );
}

function detectDelimiter(source: string) {
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const semicolonCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;

  return semicolonCount > commaCount ? ";" : ",";
}
