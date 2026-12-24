import { canBuyBook } from "@/lib/inventory";
import { notFound } from "next/navigation";
import {
  getPublishedProductBySlug,
  getPublishedProducts,
} from "@/lib/products";
import { ProductViewTracker } from "@/components/ProductViewTracker";
import { Cover, ProductCard } from "@/components/ProductCard";
import { Buy } from "@/components/Buy";
import { formatPrice } from "@/lib/format";
import Image from "next/image";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const b = await getPublishedProductBySlug((await params).slug);
  return b?{title:b.name,description:b.description,alternates:{canonical:"/produkt/"+b.slug},openGraph:{title:b.name,description:b.description,images:b.imageUrl?[b.imageUrl]:[]}}:{robots:{index:false}};
}
export default async function Book({ params }: Props) {
  const { slug } = await params;
  const all = await getPublishedProducts({ includeAdminTests: true });
  const book = all.find((b) => b.slug === slug);
  if (!book) notFound();
  return (
    <section className="wrap paper">
      <ProductViewTracker product={book} />
      <div className="spread">
        <Cover book={book} />
        <article>
          <p>E-book kulinarny · PDF</p>
          <h1>{book.name}</h1>
          <p className="subtitle">{book.description}</p>
          {book.price > 0 && <h3>{formatPrice(book.price)}</h3>}
          {canBuyBook(book) ? (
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
          <p>
            Po opłaceniu zamówienia otrzymasz PDF w załączniku e-mail.
            Przy większych plikach wyślemy bezpieczny link do pobrania.
          </p>
        </article>
      </div>
      {(book.imageUrls?.length || 0) > 1 && (
        <details className="box">
          <summary>Zajrzyj do środka</summary>
          <div className="shelf">
            {book.imageUrls?.slice(1).map((src, i) => (
              <a key={src} href={src} target="_blank" rel="noopener noreferrer">
                <Image
                  unoptimized
                  width={800}
                  height={1100}
                  src={src}
                  alt={"Strona próbna " + (i + 1)}
                />
              </a>
            ))}
          </div>
        </details>
      )}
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
