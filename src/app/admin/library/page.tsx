import { canBuyBook } from "@/lib/inventory";
import { getAdminSession } from "@/lib/supabase/admin";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminProducts } from "@/lib/products";
import { localHost, contactAddressEmail } from "@/lib/local-books";
export const dynamic = "force-dynamic";
export default async function Cms({
  searchParams,
}: {
  searchParams: Promise<{ contact?: string; saved?: string; error?: string }>;
}) {
  if ((await getAdminSession()).status !== "admin") redirect("/admin/login");
  if (!localHost((await headers()).get("host"))) redirect("/admin/products");
  const contactEmail = await contactAddressEmail();
  const books = await getAdminProducts();
  const { saved, error, contact } = await searchParams;
  return (
    <section className="wrap paper admin-library">
      <h1>Biblioteka wydawnictwa</h1>
      <p>
        Panel lokalny · Pliki pozostają na tym komputerze. Dodaj cenę, okładkę i
        pełny PDF, aby aktywować koszyk. Łączny rozmiar przesyłanych plików do
        120 MB.
      </p>
      {contact && <p role="status">Zapisano adres kontaktowy.</p>}
      <details className="box">
        <summary>Kontakt sklepu</summary>
        <form method="post" action="/api/cms">
          <label>
            Publiczny adres e-mail
            <input
              required
              type="email"
              name="contact"
              defaultValue={contactEmail}
            />
          </label>
          <button className="cta">Zapisz adres</button>
        </form>
      </details>
      {saved && (
        <p role="status">
          Zapisano zmiany. <a href={"/produkt/" + saved}>Zobacz produkt</a>
        </p>
      )}
      {error && (
        <p role="alert">
          Sprawdź dane i formaty plików. Identyfikator musi być unikalny.
        </p>
      )}
      {[...books, undefined].map((b) => (
        <details key={b?.slug || "new"} className="box">
          <summary>
            {b?.name || "Dodaj tom lub zestaw"} ·{" "}
            {b && canBuyBook(b) ? "Dostępny" : "Szkic"}
          </summary>
          <form method="post" action="/api/cms" encType="multipart/form-data">
            <input type="hidden" name="existing" value={b?.slug || ""} />
            <label>
              Identyfikator w adresie
              <input
                required
                name="slug"
                readOnly={!!b}
                defaultValue={b?.slug}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
              />
            </label>
            <label>
              Tytuł
              <input required name="name" defaultValue={b?.name} />
            </label>
            <label>
              Kategoria
              <input required name="category" defaultValue={b?.category} />
            </label>
            <label>
              Opis
              <textarea
                required
                name="description"
                defaultValue={b?.description}
              />
            </label>
            <label>
              Zawartość (każda informacja w osobnym wierszu)
              <textarea
                rows={6}
                name="features"
                defaultValue={b?.features.join("\n")}
              />
            </label>
            <label>
              Cena w zł
              <input
                name="price"
                type="number"
                step=".01"
                min="0"
                defaultValue={b?.price || ""}
              />
            </label>
            <label>
              <input
                name="bundle"
                type="checkbox"
                defaultChecked={b?.isBundle}
              />{" "}
              Zestaw w jednym PDF
            </label>
            <label>
              Okładka {b?.imageUrl && "✓"}
              <input
                name="cover"
                type="file"
                accept="image/jpeg,image/png,image/webp"
              />
            </label>
            <label>
              Publiczne strony próbne (JPG, PNG, WebP) ·{" "}
              {Math.max(0, (b?.imageUrls?.length || 0) - 1)}
              <input
                name="samples"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
              />
            </label>
            <label>
              Prywatny PDF
              <input name="pdf" type="file" accept=".pdf" />
            </label>
            <button className="cta">Zapisz</button>
          </form>
        </details>
      ))}
    </section>
  );
}
