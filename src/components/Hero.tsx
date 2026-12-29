import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/types/product";
import { Cover } from "./ProductCard";
import type { HomeContent } from "@/lib/home-content";
export function Hero({
  books,
  content,
}: {
  books: Product[];
  content: HomeContent;
}) {
  return (
    <section
      className="hero"
      style={
        {
          "--hero-photo": "url(" + JSON.stringify(content.background) + ")",
        } as React.CSSProperties
      }
    >
      <div className="wrap">
        <div className="pitch">
          <h1 style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
            {content.headline}
          </h1>
          {books.length ? (
            <>
              <p>{content.intro}</p>
              <a className="cta" href="#ebooki">
                Zobacz e-booki
              </a>
            </>
          ) : (
            <>
              <p>{content.soon}</p>
              <a className="cta" href="#o-marce">
                Poznaj nas
              </a>
            </>
          )}
        </div>
        <div className="tablets">
          {!books.length &&
            [content.photo, content.banner].map((id, i) => (
              <div className="food-print" key={i}>
                <Image
                  className="cover"
                  src={id}
                  alt=""
                  unoptimized
                  width={720}
                  height={960}
                />
              </div>
            ))}
          {books.map((b) => (
            <Link aria-label={b.name} href={"/produkt/" + b.slug} key={b.slug}>
              <Cover eager book={b} />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
