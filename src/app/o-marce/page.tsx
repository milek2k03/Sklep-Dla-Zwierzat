import Link from "next/link";
import Image from "next/image";
export default function About() {
  return (
    <section className="wrap paper spread">
      <article>
        <h1>O marce</h1>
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
        <Link href="/produkty" className="cta">
          Poznaj serię
        </Link>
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
