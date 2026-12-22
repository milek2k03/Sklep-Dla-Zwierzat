import Link from "next/link";
import Image from "next/image";
import { contactAddressEmail } from "@/lib/local-books";
import { getPublishedProducts } from "@/lib/products";
import { Hero } from "@/components/Hero";
import { ProductCard } from "@/components/ProductCard";
export const dynamic = "force-dynamic";
export default async function Home({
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
  const list = books.filter(
    (b) =>
      (!kategoria || b.category === kategoria) &&
      normalize([b.name, b.description, ...b.features].join(" ")).includes(
        normalize(q.trim()),
      ),
  );
  return (
    <>
      <Hero books={books.slice(0, 2)} />
      <section id="ebooki" className="wrap paper">
        {books.length ? (
          <>
            <h2>Poznaj nasze e-booki</h2>
            <details open={Boolean(q || kategoria)}>
              <summary>Szukaj i filtruj</summary>
              <form action="/#ebooki" method="get" className="filters">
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
                  {Array.from(new Set(books.map((b) => b.category))).map(
                    (c) => (
                      <option key={c}>{c}</option>
                    ),
                  )}
                </select>
                <button className="cta">Szukaj</button>
              </form>
            </details>
            <div className="shelf">
              {list.map((book) => (
                <ProductCard key={book.slug} book={book} />
              ))}
            </div>
            {!list.length && (
              <p>
                Brak wyników. <Link href="/#ebooki">Pokaż wszystkie e-booki</Link>
              </p>
            )}
          </>
        ) : (
          <>
            <h2>E-booki już wkrótce</h2>
            <p>
              Tu znajdziesz nasze pierwsze e-booki z przepisami i planami
              posiłków.
            </p>
          </>
        )}
      </section>
      <About hasBooks={books.length > 0} />
      <Contact />
    </>
  );
}

function About({ hasBooks }: { hasBooks: boolean }) {
  return (
    <section id="o-marce" className="wrap paper spread">
      <article>
        <h2>O marce</h2>
        <p className="subtitle">
          Szczypta Ciepła powstała z myślą o codziennym gotowaniu.
        </p>
        <p>
          Co zabrać jutro do pracy? Jak zaplanować obiady na cały tydzień? Nasze
          e-booki łączą przepisy na dwie porcje z gotowymi planami na dni
          robocze.
        </p>
        <p>
          Wybierz plan, otwórz interaktywną listę zakupów i zaznacz to, co masz
          już w kuchni.
        </p>
        <a href={hasBooks ? "#ebooki" : "#kontakt"} className="cta">
          {hasBooks ? "Poznaj serię" : "Napisz do nas"}
        </a>
      </article>
      <Image
        className="cover"
        width={750}
        height={1000}
        src="/images/52c6.webp"
        alt="Makaron z bazylią i pomidorami"
      />
    </section>
  );
}

async function Contact() {
  const email = await contactAddressEmail();
  return (
    <section id="kontakt" className="wrap paper spread">
      <div>
        <h2>Kontakt</h2>
        <p className="subtitle">
          Masz pytanie o e-book lub potrzebujesz pomocy z pobraniem?
        </p>
      </div>
      <div>
        <p>
          Napisz na <a href={"mailto:" + email}>{email}</a>. W sprawie zakupu
          dołącz numer zamówienia.
        </p>
        <Link className="cta" href="/konto">
          Moje e-booki
        </Link>
      </div>
    </section>
  );
}
