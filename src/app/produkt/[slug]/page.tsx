import { Suspense } from "react";
import { canBuyBook, previewBook } from "@/lib/inventory";
import { notFound } from "next/navigation";
import {
  getPublishedProductBySlug,
  getPublishedProducts,
} from "@/lib/products";
import { ProductViewTracker } from "@/components/ProductViewTracker";
import { Cover, ProductCard } from "@/components/ProductCard";
import { Buy } from "@/components/Buy";
import { formatPrice } from "@/lib/format";
import { Preview } from "@/components/Preview";
import { Reviews } from "@/components/Reviews";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const b = await getPublishedProductBySlug((await params).slug);
  return b
    ? {
        title: b.edition ? b.name + ". " + b.edition.subtitle : b.name,
        description: b.description,
        alternates: { canonical: "/produkt/" + b.slug },
        openGraph: {
          title: b.edition ? b.name + ". " + b.edition.subtitle : b.name,
          description: b.description,
          images: b.imageUrl ? [b.imageUrl] : [],
        },
      }
    : { robots: { index: false } };
}
export default async function Book({ params }: Props) {
  const { slug } = await params;
  const all = await getPublishedProducts({ includeAdminTests: true });
  const book = all.find((b) => b.slug === slug);
  if (!book) notFound();
  return (
    <section className="wrap paper">
      {canBuyBook(book) && !book.id.startsWith("SC-TEST-") && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Product",
              name: book.name,
              description: book.description,
              sku: book.id,
              brand: { "@type": "Brand", name: "Szczypta Ciepła" },
              image: new URL(
                book.imageUrl!,
                process.env.NEXT_PUBLIC_APP_URL ||
                  "https://www.szczyptaciepla.pl",
              ).href,
              offers: {
                "@type": "Offer",
                price: book.price.toFixed(2),
                priceCurrency: "PLN",
                availability: "https://schema.org/InStock",
                url: new URL(
                  "/produkt/" + book.slug,
                  process.env.NEXT_PUBLIC_APP_URL ||
                    "https://www.szczyptaciepla.pl",
                ).href,
              },
            }).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <ProductViewTracker product={book} />
      <div className="spread">
        <div>
          <Cover eager book={book} />
          <Preview pages={book.imageUrls?.slice(1) ?? []} />
        </div>
        <article className="book-info">
          <p className="edition-number" style={{ color: book.edition?.accent }}>
            {book.edition ? "Tom 0" + book.edition.volume + " · " : ""}E-book
            kulinarny · PDF
          </p>
          <h1>{book.name}</h1>
          <p className="book-description">{book.description}</p>
          {book.price > 0 && (
            <strong className="book-price">{formatPrice(book.price)}</strong>
          )}
          {previewBook(book) && (
            <p>Cena do ustalenia · tylko podgląd koszyka</p>
          )}
          {canBuyBook(book) || previewBook(book) ? (
            <Buy book={book} />
          ) : (
            <p>
              <strong>W przygotowaniu</strong>
            </p>
          )}
          <ul>
            {book.features.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
          {book.edition && (
            <details className="edition-chapters">
              <summary>Spis rozdziałów</summary>
              <ol>
                {book.edition.chapters.map((chapter, i) => (
                  <li key={chapter}>
                    {i + 1}. {chapter}
                  </li>
                ))}
              </ol>
            </details>
          )}
          <p>
            Po opłaceniu zamówienia każdy tom otrzymasz w osobnym mailu z
            załącznikiem PDF. Jeśli plik będzie za duży, wyślemy link do
            pobrania.
          </p>
        </article>
      </div>
      {canBuyBook(book) && (
        <div className="mobile-order">
          <span>
            {book.name}
            <strong>{formatPrice(book.price)}</strong>
          </span>
          <Buy book={book} compact />
        </div>
      )}
      {book.edition && <p className="edition-notice">{book.edition.notice}</p>}
      <Suspense fallback={null}>
        <Reviews slug={book.slug} />
      </Suspense>
      {all.length > 1 && (
        <>
          <h3>Pozostałe wydania</h3>
          <div className="shelf">
            {all
              .filter((b) => b.slug !== slug)
              .map((b) => (
                <ProductCard key={b.slug} book={b} />
              ))}
          </div>
        </>
      )}
    </section>
  );
}
