"use client";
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
        <Link href="/produkty">E-booki</Link>
        <Link href="/konto">Moje e-booki</Link>
        <Link href="/kontakt">Kontakt</Link>
        <Link href="/regulamin">Regulamin</Link>
        <Link href="/polityka-prywatnosci">Prywatność</Link>
      </div>
    </footer>
  );
}
