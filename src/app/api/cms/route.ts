import { privateFolder, database, writeRows } from "@/lib/local-db";
import { getAdminSession } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";
import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { folder, localHost, readBooks } from "@/lib/local-books";
import { products } from "@/lib/products";
export async function POST(request: Request) {
  if ((await getAdminSession()).status !== "admin")
    return new Response(null, { status: 403 });
  const host = request.headers.get("host");
  if (!localHost(host) || request.headers.get("origin") !== "http://" + host)
    return new Response(null, { status: 403 });
  const back = (query: string) =>
    NextResponse.redirect("http://" + host + "/admin/library?" + query, 303);
  try {
    if (Number(request.headers.get("content-length")) > 120 * 1024 ** 2)
      return back("error=size");
    const form = await request.formData();
    if (form.has("contact")) {
      const email = z.email().max(180).parse(form.get("contact"));
      await mkdir(folder, { recursive: true });
      database()
        .prepare("insert or replace into settings values(?,?)")
        .run("contact", email);
      return back("contact=1");
    }
    const title = z.string().trim().min(1).max(120);
    const data = z
      .object({
        slug: title.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
        name: title,
        category: title,
        description: z.string().trim().min(1).max(5000),
        price: z.coerce.number().min(0).max(99999).multipleOf(0.01),
      })
      .parse(Object.fromEntries(form));
    const { slug } = data;
    const list = await readBooks(products);
    const old = list.find((b) => b.slug === slug);
    if ((old?.slug || "") !== form.get("existing")) return back("error=slug");
    await mkdir(folder, { recursive: true });
    async function image(file: File) {
      const name = crypto.randomUUID() + ".webp";
      const source = sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 45000000,
      });
      if (!["jpeg", "png", "webp"].includes((await source.metadata()).format))
        throw Error("image");
      await source
        .rotate()
        .resize({ width: 1800, withoutEnlargement: true })
        .webp({ quality: 92 })
        .toFile(path.join(folder, name));
      return "/api/cms/" + name;
    }
    const file = form.get("cover") as File;
    const cover = file?.size ? await image(file) : old?.imageUrl;
    const samples = form
      .getAll("samples")
      .filter((f): f is File => f instanceof File && f.size > 0);
    if (samples.length && !cover) return back("error=cover");
    const previews = samples.length
      ? await Promise.all(samples.map(image))
      : old?.imageUrls?.slice(1) || [];
    const pdf = form.get("pdf") as File;
    const dest = path.join(privateFolder, slug + ".pdf");
    if (pdf?.size) {
      const bytes = Buffer.from(await pdf.arrayBuffer());
      if (
        bytes.subarray(0, 5).toString() !== "%PDF-" ||
        !bytes.subarray(-2048).includes("%%EOF")
      )
        return back("error=pdf");
      await writeFile(dest + ".tmp", bytes);
      await rename(dest + ".tmp", dest);
    }
    const book = {
      ...old,
      ...data,
      id: old?.id ?? "SC-" + slug.toUpperCase(),
      features: String(form.get("features") || "")
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
      isBundle: form.has("bundle"),
      rating: 0,
      reviewCount: 0,
      imageUrl: cover,
      imageUrls: cover ? [cover, ...previews] : [],
    };
    if (old) list[list.indexOf(old)] = book;
    else list.push(book);
    writeRows("products", list);
    return back("saved=" + slug);
  } catch {
    return back("error=data");
  }
}
