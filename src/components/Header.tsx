"use client";
import { CartRecommendationsDialog } from "./CartRecommendationsDialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShoppingBag, Menu, X } from "lucide-react";
import { useState } from "react";
import {
  selectedSlugs,
  useBundlePrompt,
  requestBundlePrompt,
  useCartHydrated,
  useCartStore,
} from "@/lib/cart-store";
export function Header({ catalog }: { catalog: string[] }) {
  const pending = useBundlePrompt((s) => s.pending);
  const path = usePathname(),
    [open, setOpen] = useState(false),
    count = useCartStore((s) => selectedSlugs(catalog, s.items).size),
    ready = useCartHydrated();
  if (path.startsWith("/admin")) return null;
  return (
    <>
      {pending && <CartRecommendationsDialog />}
      <header className="mast">
        <div
          className="wrap"
          onClick={(e) => {
            if ((e.target as Element).closest("a")) setOpen(false);
          }}
        >
          <Link href="/" className="signature">
            Szczypta Ciepła.
          </Link>
          <nav id="menu" className={open ? "shown" : ""}>
            {path === "/" ? (
              <>
                <a className="active" href="#ebooki">
                  E-booki
                </a>
                <a href="#o-marce">O marce</a>
                <a href="#kontakt">Kontakt</a>
              </>
            ) : (
              <>
                <Link
                  href="/#ebooki"
                  className={path.startsWith("/produkt/") ? "active" : ""}
                >
                  E-booki
                </Link>
                <Link href="/#o-marce">O marce</Link>
                <Link href="/#kontakt">Kontakt</Link>
              </>
            )}
          </nav>
          <Link
            className="bag"
            aria-label={"Koszyk, produktów: " + (ready ? count : 0)}
            href="/koszyk"
            onNavigate={(e) => {
              if (!ready || count === catalog.length) return;
              e.preventDefault();
              requestBundlePrompt();
            }}
          >
            <ShoppingBag strokeWidth={1.35} />
            {ready && count > 0 && <b>{count}</b>}
          </Link>
          <button
            className="toggle"
            aria-controls="menu"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
    </>
  );
}
