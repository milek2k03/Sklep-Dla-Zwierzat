import "server-only";
import { localMode, privateFolder } from "./local-db";
import { createSupabaseServiceClient } from "./supabase/server";
import { hasSupabaseServiceEnv } from "./supabase/env";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
export const defaults = {
  headline: "Pyszne\ngotowanie,\ndzień po dniu.",
  intro: "Praktyczne e-booki kulinarne na każdą okazję.",
  soon: "Pracujemy nad pierwszymi e-bookami kulinarnymi.",
  catalog: "Poznaj nasze e-booki",
  lead: "Szczypta Ciepła powstała z myślą o codziennym gotowaniu.",
  story:
    "Co zabrać jutro do pracy? Jak zaplanować obiady na cały tydzień? Nasze e-booki łączą przepisy na dwie porcje z gotowymi planami na dni robocze.\nWybierz plan, otwórz interaktywną listę zakupów i zaznacz to, co masz już w kuchni.",
  contact: "Masz pytanie o e-book lub potrzebujesz pomocy z pobraniem?",
  photo: "/images/52c6.webp",
  banner: "/images/2bd3.webp",
  background: "/images/5cef.webp",
  faq: "Jak dostanę e-book? | Po potwierdzeniu płatności wyślemy każdy e-book w osobnym mailu z załącznikiem PDF. Jeśli plik będzie za duży, otrzymasz link do pobrania.\nCzy potrzebuję konta? | Nie. W sekcji Moje e-booki podaj numer zamówienia i adres e-mail. Przy pobieraniu wpisz kod z wiadomości.\nCo zrobić, jeśli wiadomość nie dotarła? | Sprawdź spam i zakładkę Powiadomienia. Jeśli wiadomości nadal nie ma, napisz do nas i podaj numer zamówienia.",
};
export type HomeContent = typeof defaults;
const picture = z
  .string()
  .refine(
    (src) =>
      /^\/images\/[a-zA-Z0-9_-]+\.webp$/.test(src) ||
      (/^\/api\/cms\/[a-f0-9-]{36}\.webp$/.test(src) && localMode()) ||
      (!!process.env.NEXT_PUBLIC_SUPABASE_URL &&
        src.startsWith(
          process.env.NEXT_PUBLIC_SUPABASE_URL +
            "/storage/v1/object/public/product-images/home/",
        ) &&
        /\/home\/[a-f0-9-]{36}\.webp$/.test(src) &&
        !src.includes("..")),
  );

const line = z.string().trim().min(1);
export const schema = z.object({
  headline: line.max(65),
  intro: line.max(160),
  soon: line.max(160),
  catalog: line.max(80),
  lead: line.max(240),
  story: line.max(2000),
  contact: line.max(200),
  photo: picture,
  banner: picture,
  background: picture,
  faq: line
    .max(6000)
    .refine((v) =>
      v
        .split("\n")
        .every(
          (row) =>
            row.split("|").length === 2 &&
            row.split("|").every((s) => s.trim()),
        ),
    ),
});
const file = "homepage.json";
export async function homeContent() {
  try {
    if (localMode())
      return schema.parse(
        JSON.parse(await readFile(path.join(privateFolder, file), "utf8")),
      );
    if (hasSupabaseServiceEnv()) {
      const { data } = await createSupabaseServiceClient()
        .storage.from("product-images")
        .download(file);
      if (data) return schema.parse(JSON.parse(await data.text()));
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return defaults;
    console.warn("Nie udało się odczytać ustawień strony");
  }
  return defaults;
}
export async function saveContent(content: HomeContent) {
  const body = JSON.stringify(schema.parse(content));
  if (localMode()) {
    await mkdir(privateFolder, { recursive: true });
    await writeFile(path.join(privateFolder, file), body);
    return;
  }
  const { error } = await createSupabaseServiceClient()
    .storage.from("product-images")
    .upload(file, Buffer.from(body), {
      upsert: true,
      contentType: "application/json",
      cacheControl: "0",
    });
  if (error) throw error;
}
