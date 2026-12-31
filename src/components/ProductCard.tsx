import { Buy } from "./Buy";
import { canBuyBook } from "@/lib/inventory";
import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/types/product";
import { formatPrice } from "@/lib/format";
export function Cover({ book, eager = false }: { book: Product; eager?: boolean }) {
  return (
    <Image
      unoptimized
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      width={720}
      height={960}
      className={"cover " + (book.imageUrl ? "original" : "")}
      alt={book.imageUrl ? "Okładka książki „" + book.name + "”" : ""}
      src={
        book.imageUrl ||
        (book.slug === "lekko-i-fit"
          ? "/images/2bd3.webp"
          : "/images/52c6.webp")
      }
    />
  );
}
export function ProductCard({ book }: { book: Product }) {
  return (
    <article className="volume">
      <Link className="volume-link" href={"/produkt/" + book.slug} aria-label={"Zobacz e-book „" + book.name + "”"} />
      <Cover book={book} />
      {book.tag && <span className="book-tag">{book.tag}</span>}
      {book.edition && (
        <span className="edition-number" style={{ color: book.edition.accent }}>
          Tom {String(book.edition.volume).padStart(2, "0")} · PDF
        </span>
      )}
      <h3>{book.name}</h3>
      {book.edition ? (
        <>
          <p>{book.edition.subtitle}</p>
          <p className="edition-stats">
            {book.edition.recipes} przepisów · {book.edition.pages} stron
            <br />
            {book.edition.lists} interaktywnych list zakupów
            <br />
            Orientacyjne wartości odżywcze
          </p>
        </>
      ) : (
        <p>{book.features.slice(0, 2).join(" • ")}</p>
      )}
      {book.isBundle && <p>Pakiet • jeden wspólny PDF</p>}
      <strong>
        {book.compareAtPrice && book.compareAtPrice > book.price ? (
          <del className="mr-3 text-sm">{formatPrice(book.compareAtPrice)}</del>
        ) : null}
        {book.price > 0
          ? formatPrice(book.price)
          : book.edition
            ? "Cena do ustalenia"
            : "W przygotowaniu"}
      </strong>
      {canBuyBook(book) ? (
        <Buy book={book} card />
      ) : (
        <span className="cta">Zobacz e-book</span>
      )}
    </article>
  );
}
