import Link from "next/link";
import Image from "next/image";
import { contactAddressEmail } from "@/lib/local-books";
import { getPublishedProducts } from "@/lib/products";
import { Hero } from "@/components/Hero";
import { ProductCard } from "@/components/ProductCard";
export const dynamic = "force-dynamic";
export default async function Home() {
  const books = await getPublishedProducts();
  return (
    <>
      <Hero books={books.slice(0, 2)} />
      {books.length > 0 && (
        <section id="ebooki" className="wrap paper">
          <h2>Poznaj nasze e-booki</h2>
          <div className="shelf">
            {books.map((book) => (
              <ProductCard key={book.slug} book={book} />
            ))}
          </div>
        </section>
      )}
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
