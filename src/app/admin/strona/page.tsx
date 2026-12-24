import { homeContent, saveContent, schema, defaults } from "@/lib/home-content";
import { getAdminSession } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Image from "next/image";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { folder, localMode } from "@/lib/local-db";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
async function upload(file: File) {
  if (
    file.size > 3500000 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("Invalid image");
  const bytes = await sharp(Buffer.from(await file.arrayBuffer()), {
    limitInputPixels: 30000000,
  })
    .rotate()
    .resize(1600, 2000, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer();
  const name = randomUUID() + ".webp";
  if (localMode()) {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, name), bytes);
    return "/api/cms/" + name;
  }
  const bucket = createSupabaseServiceClient().storage.from("product-images");
  const { error } = await bucket.upload("home/" + name, bytes, {
    contentType: "image/webp",
  });
  if (error) throw error;
  return bucket.getPublicUrl("home/" + name).data.publicUrl;
}
const labels = {
  headline: "Nagłówek (do 65 znaków)",
  intro: "Podtytuł",
  soon: "Zapowiedź przed premierą",
  catalog: "Tytuł katalogu",
  lead: "O marce • wstęp",
  story: "Historia marki",
  contact: "Kontakt",
  faq: "FAQ • każda linia w formacie pytanie | odpowiedź",
  photo: "Zdjęcie marki i pierwsza zapowiedź",
  banner: "Druga zapowiedź",
  background: "Tło głównego banera",
};
async function auth() {
  if ((await getAdminSession()).status !== "admin") redirect("/admin/login");
}
async function save(form: FormData) {
  "use server";
  await auth();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success)
    redirect("/admin/strona?blad=" + String(parsed.error.issues[0].path[0]));
  for (const k of ["photo", "banner", "background"] as const) {
    const f = form.get(k + "File");
    if (f instanceof File && f.size) {
      try {
        parsed.data[k] = await upload(f);
      } catch {
        redirect("/admin/strona?blad=" + k);
      }
    }
  }
  await saveContent(parsed.data);
  revalidatePath("/");
  redirect("/admin/strona?ok=1");
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; blad?: string }>;
}) {
  await auth();
  const content = await homeContent(),
    params = await searchParams;
  const photos = ["52c6.webp", "2bd3.webp", "5cef.webp"];
  return (
    <form action={save} className="mx-auto grid max-w-3xl gap-5 p-5">
      <h1>Strona główna</h1>
      {params.ok && <p role="status">Zapisano zmiany.</p>}
      {params.blad && (
        <p role="alert">
          Sprawdź pole {labels[params.blad as keyof typeof labels]}.
        </p>
      )}
      {(Object.keys(labels) as (keyof typeof defaults)[]).map((k) => (
        <label key={k} className="grid gap-2">
          {labels[k]}
          {k === "photo" || k === "banner" || k === "background" ? (
            <>
              <div className="flex flex-wrap gap-3">
                {photos.map((f) => (
                  <figure key={f}>
                    <Image
                      src={"/images/" + f}
                      alt=""
                      width={100}
                      height={120}
                    />
                    <figcaption>{f}</figcaption>
                  </figure>
                ))}
              </div>
              <Image
                unoptimized
                src={content[k]}
                width={140}
                height={180}
                alt="Aktualne zdjęcie"
              />
              <select name={k} defaultValue={content[k]}>
                {!content[k].startsWith("/images/") && (
                  <option value={content[k]}>Własne zdjęcie</option>
                )}
                {photos.map((f) => (
                  <option key={f} value={"/images/" + f}>
                    {f}
                  </option>
                ))}
              </select>
              <span>
                Lub wgraj własne zdjęcie do 3,5 MB (łącznie do 4 MB na zapis)
              </span>
              <input
                type="file"
                name={k + "File"}
                accept="image/jpeg,image/png,image/webp"
              />
            </>
          ) : (
            <textarea
              required
              name={k}
              defaultValue={content[k]}
              rows={k === "faq" ? 10 : k === "story" ? 6 : 3}
            />
          )}
        </label>
      ))}
      <button className="rounded-lg bg-orange-400 p-3 text-black">
        Zapisz zmiany
      </button>
    </form>
  );
}
