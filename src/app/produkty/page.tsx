import { getPublishedProducts } from "@/lib/products";
import { ProductCard } from "@/components/ProductCard";
export const dynamic = "force-dynamic";
export const metadata = { title: "E-booki kulinarne" };
export default async function Catalog({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kategoria?: string }>;
}) {
  const params = await searchParams;
  const q = String(params.q || ""),
    kategoria = String(params.kategoria || "");
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replaceAll("ł", "l");
  const books = await getPublishedProducts();
  if (!books.length)
    return (
      <section className="wrap paper">
        <h1>E-booki kulinarne</h1>
        <p>
          Pracujemy nad pierwszymi e-bookami. Gdy będą gotowe, znajdziesz je
          tutaj.
        </p>
      </section>
    );
  const list = books.filter(
    (b) =>
      (!kategoria || b.category === kategoria) &&
      normalize([b.name, b.description, ...b.features].join(" ")).includes(
        normalize(q.trim()),
      ),
  );
  return (
    <section className="wrap paper">
      <h1>E-booki kulinarne</h1>
      <form className="filters">
        <input
          aria-label="Szukaj"
          name="q"
          placeholder="Szukaj w serii"
          defaultValue={q}
        />
        <select
          aria-label="Kategoria"
          name="kategoria"
          defaultValue={kategoria}
        >
          <option value="">Wszystkie kategorie</option>
          {Array.from(new Set(books.map((b) => b.category))).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button className="cta">Szukaj</button>
      </form>
      <div className="shelf">
        {list.map((book) => (
          <ProductCard key={book.slug} book={book} />
        ))}
      </div>
      {!list.length && (
        <p>
          Brak wyników. <a href="/produkty">Pokaż wszystkie e-booki</a>
        </p>
      )}
    </section>
  );
}
