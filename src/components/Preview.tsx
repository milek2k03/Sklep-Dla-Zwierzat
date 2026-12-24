"use client";
import Image from "next/image";
import { useState, useRef } from "react";
export function Preview({ pages }: { pages: string[] }) {
  const [index, set] = useState(0);
  const touch = useRef<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!pages.length) return null;
  function step(n: number) {
    set((i) => Math.max(0, Math.min(pages.length - 1, i + n)));
  }
  return (
    <div className="my-6 text-center">
      <button className="cta" onClick={() => dialog.current?.showModal()}>
        Zajrzyj do środka
      </button>
      <dialog
        className="reader"
        ref={dialog}
        aria-label="Strony próbne"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        <div>
          <button onClick={() => dialog.current?.close()}>Zamknij ×</button>
        </div>
        <Image
          unoptimized
          width={900}
          height={1200}
          src={pages[index]}
          alt={"Strona próbna " + (index + 1)}
          onTouchStart={(e) => {
            touch.current =
              e.touches.length === 1 ? e.touches[0].clientX : null;
          }}
          onTouchEnd={(e) => {
            if (touch.current === null) return;
            const d = touch.current - e.changedTouches[0].clientX;
            if (Math.abs(d) > 55) step(Math.sign(d));
            touch.current = null;
          }}
        />
        <div>
          <button
            disabled={index === 0}
            onClick={() => step(-1)}
            aria-label="Poprzednia strona"
          >
            ←
          </button>
          <span aria-live="polite">
            {index + 1} / {pages.length}
          </span>
          <button
            aria-label="Następna strona"
            disabled={index === pages.length - 1}
            onClick={() => step(1)}
          >
            →
          </button>
        </div>
      </dialog>
    </div>
  );
}
