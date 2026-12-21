import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/types/product";
import { Cover } from "./ProductCard";
export function Hero({ books }: { books: Product[] }) {
  return (
    <section className="hero">
      <div className="wrap">
        <div className="pitch">
          <h1>
            Pyszne <br />
            gotowanie,
            <br />
            dzień po dniu.
          </h1>
          {books.length ? (
            <>
              <p>
                Praktyczne e-booki kulinarne
                <br />
                na każdą okazję.
              </p>
              <a className="cta" href="#ebooki">
                Zobacz e-booki
              </a>
            </>
          ) : (
            <>
              <p>
                Pracujemy nad pierwszymi
                <br />
                e-bookami kulinarnymi.
              </p>
              <Link className="cta" href="/o-marce">
                Poznaj nas
              </Link>
            </>
          )}
        </div>
        <div className="tablets">
          {!books.length &&
            ["52c6", "2bd3"].map((id) => (
              <div className="food-print" key={id}>
                <Image
                  className="cover"
                  src={"/images/" + id + ".webp"}
                  alt=""
                  unoptimized
                  width={720}
                  height={960}
                />
              </div>
            ))}
          {books.map((b) => (
            <Link aria-label={b.name} href={"/produkt/" + b.slug} key={b.slug}>
              <Cover book={b} />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
