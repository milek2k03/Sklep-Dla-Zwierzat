import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/supabase/admin";
import { getAdminProducts } from "@/lib/products";
import { readPlan, savePlan } from "@/lib/offer-storage";
import { planSchema } from "@/lib/offer-plan";
import { Editor } from "./Editor";
async function catalog() {
  if ((await getAdminSession()).status !== "admin") redirect("/admin/login");
  return (await getAdminProducts())
    .filter((b) => b.id.startsWith("SC-") && !b.id.startsWith("SC-TEST-"))
    .map(({ name, slug, price, isActive }) => ({
      name,
      slug,
      price,
      active: !!isActive,
    }));
}
async function save(_: string, form: FormData) {
  "use server";
  const books = await catalog();
  if (!books.length) return "Nie udało się odczytać katalogu.";
  const dates = (key: string) => ({
    from: String(form.get(key + "-from") || ""),
    to: String(form.get(key + "-to") || ""),
  });
  const result = planSchema.safeParse({
    rankedPrices: form.has("rankedPrices"),
    releases: books
      .map((b) => ({ slug: b.slug, ...dates(b.slug) }))
      .filter((b) => b.from || b.to),
    bundles: form
      .getAll("key")
      .map((id) => ({
        title: form.get(id + "-title"),
        price: Math.round(Number(form.get(id + "-price")) * 100),
        slugs: form.getAll(id + "-slug"),
        ...dates(String(id)),
      })),
  });
  if (!result.success)
    return result.error.issues[0]?.code === "custom"
      ? result.error.issues[0].message
      : "Sprawdź nazwę, daty, cenę i wybierz co najmniej dwa tomy.";
  for (const b of result.data.bundles) {
    const group = books.filter((book) => b.slugs.includes(book.slug));
    if (
      group.length !== b.slugs.length ||
      group.reduce((n, book) => n + Math.round(book.price * 100), 0) <= b.price
    )
      return "Wybierz dostępne tytuły i podaj cenę niższą od ich sumy.";
  }
  try {
    await savePlan(result.data);
  } catch {
    return "Zapis się nie powiódł. Spróbuj ponownie.";
  }
  revalidatePath("/", "layout");
  return "Zapisano zmiany.";
}
export default async function Page() {
  const books = await catalog();
  return <Editor books={books} plan={await readPlan()} save={save} />;
}
