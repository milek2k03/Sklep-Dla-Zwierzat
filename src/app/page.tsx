import { unstable_cache } from "next/cache";
import { Suspense } from "react";
import { BundlePanel } from "@/components/BundlePanel";
import { bundleOffers } from "@/lib/bundles";
import { homeContent, type HomeContent } from "@/lib/home-content";
import { Newsletter } from "@/components/Newsletter";
import { Reviews } from "@/components/Reviews";
import Link from "next/link";
import Image from "next/image";
import { contactAddressEmail } from "@/lib/local-books";
import { getPublishedProducts } from "@/lib/products";
import { Hero } from "@/components/Hero";
import { ProductCard } from "@/components/ProductCard";
const publicHomeContent =
  process.env.NODE_ENV === "production"
    ? unstable_cache(homeContent, ["storefront-home"], { revalidate: 60 })
    : homeContent;
export const metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    title: "Szczypta Ciepła • E-booki kulinarne",
    locale: "pl_PL",
    type: "website",
    images: ["/udostepnij"],
  },
  twitter: { card: "summary_large_image", images: ["/udostepnij"] },
};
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
  const [books, content] = await Promise.all([
    getPublishedProducts(),
    publicHomeContent(),
  ]);
  const list = books.filter(
    (b) =>
      (!kategoria || b.category === kategoria) &&
      normalize(
        [
          b.name,
          b.description,
          b.edition?.subtitle,
          ...(b.edition?.chapters ?? []),
          ...b.features,
        ].join(" "),
      ).includes(normalize(q.trim())),
  );
  return (
    <>
      <Hero
        content={content}
        books={books.slice(0, 3)}
        deal={bundleOffers(list, [])[0]}
      />
      <section id="ebooki" className="wrap paper">
        {books.length ? (
          <>
            <h2>{content.catalog}</h2>
            {bundleOffers(list, []).map((o) => (
              <BundlePanel home key={o.books[0].slug} offer={o} />
            ))}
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
            <div className={list.length === 3 ? "shelf trilogy" : "shelf"}>
              {list.map((book) => (
                <ProductCard key={book.slug} book={book} />
              ))}
            </div>
            {list[0]?.edition && (
              <p className="edition-notice">{list[0].edition.notice}</p>
            )}
            {!list.length && (
              <p>
                Brak wyników.{" "}
                <Link href="/#ebooki">Pokaż wszystkie e-booki</Link>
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
      <Suspense fallback={null}>
        <Reviews />
      </Suspense>
      <About content={content} hasBooks={books.length > 0} />
      <section className="wrap paper questions" id="faq">
        <h2>Najczęstsze pytania</h2>
        {content.faq.split("\n").map((row, i) => {
          const [q, a] = row.split("|");
          return (
            <details key={i}>
              <summary>{q.trim()}</summary>
              <p>{a.trim()}</p>
            </details>
          );
        })}
      </section>
      {(process.env.NEWSLETTER_ENABLED === "true" ||
        process.env.MARKETING_ENABLED === "true") &&
        process.env.MARKETING_UNSUBSCRIBE_SECRET &&
        process.env.MARKETING_UNSUBSCRIBE_SECRET.length >= 32 &&
        process.env.RESEND_API_KEY &&
        process.env.STORE_FROM_EMAIL && <Newsletter />}
      <Contact content={content} />
    </>
  );
}

function About({
  hasBooks,
  content,
}: {
  hasBooks: boolean;
  content: HomeContent;
}) {
  return (
    <section id="o-marce" className="wrap paper spread">
      <article>
        <h2>O marce</h2>
        <p className="subtitle">{content.lead}</p>
        {content.story.split("\n").map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <a href={hasBooks ? "#ebooki" : "#kontakt"} className="cta">
          {hasBooks ? "Poznaj serię" : "Napisz do nas"}
        </a>
      </article>
      <Image
        className="cover"
        width={750}
        height={1000}
        unoptimized
        src={content.photo}
        alt=""
      />
    </section>
  );
}

async function Contact({ content }: { content: HomeContent }) {
  const email = await contactAddressEmail();
  return (
    <section id="kontakt" className="wrap paper spread">
      <div>
        <h2>Kontakt</h2>
        <p className="subtitle">{content.contact}</p>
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
