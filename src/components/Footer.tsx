"use client";
import { Consent } from "./Consent";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function Footer() {
  const p = usePathname();
  return p.startsWith("/admin") ? null : (
    <footer className="foot">
      <div className="wrap">
        <Link className="signature" href="/">
          Szczypta Ciepła.
        </Link>
        {p === "/" ? (
          <a href="#ebooki">E-booki</a>
        ) : (
          <Link href="/#ebooki">E-booki</Link>
        )}
        <Link href="/konto">Moje e-booki</Link>
        {p === "/" ? (
          <a href="#kontakt">Kontakt</a>
        ) : (
          <Link href="/#kontakt">Kontakt</Link>
        )}
        <Link href="/regulamin">Regulamin</Link>
        <Link href="/polityka-prywatnosci">Prywatność</Link>
      </div>
      <div className="wrap text-sm">
        <Consent />
      </div>
    </footer>
  );
}
