"use server";
import { purchase, verified } from "@/lib/downloads";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { getAdminSession } from "@/lib/supabase/admin";
import { localMode } from "@/lib/local-admin";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
export async function review(token: string, form: FormData) {
  const book = await purchase(token);
  if (!book || !(await verified(book.owner))) redirect("/konto");
  const parsed = z
    .object({
      body: z
        .string()
        .trim()
        .min(5)
        .max(800)
        .refine((v) => !/@|https?:|www\./i.test(v)),
      stars: z.coerce.number().int().min(1).max(5),
      publish: z.literal("on"),
    })
    .safeParse(Object.fromEntries(form));
  const url = "/pobierz/" + token + "?stan=";
  if (!parsed.success) redirect(url + "tresc");
  const { body, stars } = parsed.data;
  const { error } = await createSupabaseServiceClient()
    .from("book_reviews")
    .insert({ item_id: book.itemId, body, stars });
  redirect(
    url + (!error ? "opinia" : error.code === "23505" ? "istnieje" : "problem"),
  );
}
export async function moderate(form: FormData) {
  if (localMode() || (await getAdminSession()).status !== "admin")
    redirect("/admin/login");
  const id = z.string().uuid().parse(form.get("id"));
  const state = z
    .enum(["published", "hidden", "pending"])
    .parse(form.get("state"));
  const { error } = await createSupabaseServiceClient()
    .from("book_reviews")
    .update({ state })
    .eq("item_id", id);
  if (error) throw Error("Nie udało się zmienić statusu opinii");
  revalidatePath("/admin/opinie");
  revalidatePath("/");
}
