"use client";
import Image from "next/image";
import { useState, useRef, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, X } from "lucide-react";
const query = "(min-width: 860px) and (min-height: 520px)";
function subscribe(fn: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", fn);
  return () => media.removeEventListener("change", fn);
}
export function Preview({ pages }: { pages: string[] }) {
  const wide = useSyncExternalStore(
    subscribe,
    () => matchMedia(query).matches,
    () => false,
  );
  const [index, set] = useState(0),
    [zoom, setZoom] = useState(false),
    [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    touch = useRef<number | null>(null),
    area = useRef<HTMLDivElement>(null);
  if (!pages.length) return null;
  const size = wide && !zoom ? 2 : 1,
    first = index - (index % size),
    end = Math.min(first + size, pages.length);
  function step(n: number) {
    const next = first + size * n;
    if (next >= 0 && next < pages.length) {
      set(next);
      area.current?.scrollTo(0, 0);
    }
  }
  return (
    <div className="my-6 text-center">
      <button
        className="cta"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Zajrzyj do środka
      </button>
      <dialog
        className="reader"
        ref={dialog}
        aria-label="Strony próbne"
        onClose={() => {
          setOpen(false);
          setZoom(false);
          set(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        <div>
          <button onClick={() => setZoom(!zoom)}>
            {zoom ? <ZoomOut /> : <ZoomIn />}
            {zoom ? "Dopasuj" : "Powiększ"}
          </button>
          <button
            aria-label="Zamknij podgląd"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        <div
          ref={area}
          className={zoom ? "samples enlarged" : "samples"}
          onTouchStart={(e) => {
            touch.current =
              !zoom && e.touches.length === 1 ? e.touches[0].clientX : null;
          }}
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const d = touch.current - e.changedTouches[0].clientX;
            if (Math.abs(d) > 55) step(Math.sign(d));
            touch.current = null;
          }}
        >
          {open &&
            pages.slice(first, end).map((src, i) => (
              <Image
                key={src}
                unoptimized
                loading="eager"
                width={900}
                height={1200}
                alt={"Strona próbna " + (first + i + 1)}
                src={src}
                onClick={() => {
                  set(first + i);
                  setZoom(!zoom);
                }}
              />
            ))}
        </div>
        <div>
          <button
            disabled={first === 0}
            onClick={() => step(-1)}
            aria-label="Poprzednia strona"
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite">
            {end > first + 1 ? first + 1 + " i " + end : first + 1} z{" "}
            {pages.length}
          </span>
          <button
            disabled={end === pages.length}
            onClick={() => step(1)}
            aria-label="Następna strona"
          >
            <ChevronRight />
          </button>
        </div>
      </dialog>
    </div>
  );
}
