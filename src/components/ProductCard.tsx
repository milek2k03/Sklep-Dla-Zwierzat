import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/types/product";
import { formatPrice } from "@/lib/format";
export function Cover({ book }: { book: Product }) {
  return (
    <Image
      unoptimized
      width={720}
      height={960}
      className={"cover " + (book.imageUrl ? "original" : "")}
      alt={book.imageUrl ? "Okładka – " + book.name : ""}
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
    <Link className="volume" href={"/produkt/" + book.slug}>
      <Cover book={book} />
      {book.tag && <span className="book-tag">{book.tag}</span>}
      <h3>{book.name}</h3>
      <p>{book.features.slice(0, 2).join(" • ")}</p>
      {book.isBundle && <p>Pakiet • jeden wspólny PDF</p>}
      <strong>
        {book.compareAtPrice && book.compareAtPrice > book.price ? (
          <del className="mr-3 text-sm">{formatPrice(book.compareAtPrice)}</del>
        ) : null}
        {book.price > 0 ? formatPrice(book.price) : "W przygotowaniu"}
      </strong>
      <span className="cta">
        {book.isBundle ? "Zobacz zestaw" : "Zobacz e-book"}
      </span>
    </Link>
  );
}
