import { formatPrice } from "@/lib/format";
import type { bundleOffers } from "@/lib/bundles";
import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/types/product";
import { Cover } from "./ProductCard";
import type { HomeContent } from "@/lib/home-content";
export function Hero({
  books,
  content,
  deal,
}: {
  books: Product[];
  content: HomeContent;
  deal?: ReturnType<typeof bundleOffers>[number];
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
                {deal
                  ? "Zobacz pakiet za " + formatPrice(deal.price / 100)
                  : "Zobacz e-booki"}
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
        <div className={books.length === 3 ? "tablets trio" : "tablets"}>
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
              <span className="tablet-frame">
                <Cover eager book={b} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
