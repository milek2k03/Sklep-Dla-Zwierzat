"use client";

import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  ReceiptText,
} from "lucide-react";
import { formatPrice } from "@/lib/format";
import { AutoFitText } from "./AutoFitText";

const periods = [
  "Ogółem",
  "Dzień",
  "Tydzień",
  "Miesiąc",
  "Kwartał",
  "Rok",
] as const;
type Period = (typeof periods)[number];

function interval(today: string, period: Period, offset: number) {
  const date = new Date(today + "T00:00:00Z");
  const day = date.getUTCDate();
  const month = date.getUTCMonth();
  const year = date.getUTCFullYear();
  const key = () => date.toISOString().slice(0, 10);
  if (period === "Ogółem") return { from: "", to: today, label: "Cały okres" };
  const days = period === "Tydzień" ? 7 : 1;
  const months =
    period === "Miesiąc"
      ? 1
      : period === "Kwartał"
        ? 3
        : period === "Rok"
          ? 12
          : 0;
  if (months)
    date.setUTCFullYear(
      year,
      Math.floor(month / months) * months + offset * months,
      1,
    );
  else
    date.setUTCDate(
      day + offset * days - (days === 7 ? (date.getUTCDay() + 6) % 7 : 0),
    );
  const from = key();
  if (months) date.setUTCMonth(date.getUTCMonth() + months, 0);
  else date.setUTCDate(date.getUTCDate() + days - 1);
  const to = key() > today ? today : key();
  const display = (s: string) => s.split("-").reverse().join(".");
  return {
    from,
    to,
    label: from === to ? display(from) : display(from) + " – " + display(to),
  };
}

export function SalesPeriod({
  daily,
  today,
  children,
}: {
  daily: Record<
    string,
    { cents: number; count: number; titles: Record<string, number> }
  >;
  today: string;
  children: ReactNode;
}) {
  const [period, setPeriod] = useState<Period>("Ogółem");
  const [offset, setOffset] = useState(0);
  const { from, to, label } = interval(today, period, offset);
  const titles = new Map<string, number>();
  let cents = 0,
    count = 0;
  for (const [key, value] of Object.entries(daily)) {
    if (key >= from && key <= to) {
      cents += value.cents;
      count += value.count;
      for (const [name, n] of Object.entries(value.titles))
        titles.set(name, (titles.get(name) ?? 0) + n);
    }
  }
  const arrow =
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-white/15 hover:bg-white/10 disabled:opacity-30";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Okres sprzedaży"
          className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#181d25] p-1"
        >
          {periods.map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={name === period}
              onClick={() => {
                setPeriod(name);
                setOffset(0);
              }}
              className="min-h-10 rounded-md px-3 text-sm font-semibold text-slate-300 hover:bg-white/10 aria-pressed:bg-[#f4a261]! aria-pressed:text-[#15171b]!"
            >
              {name}
            </button>
          ))}
        </div>
        {period !== "Ogółem" && (
          <div className="flex items-center gap-2 text-sm tabular-nums">
            <button
              className={arrow}
              aria-label="Poprzedni okres"
              onClick={() => setOffset((n) => n - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span aria-live="polite" className="text-center">
              {label}
            </span>
            <button
              className={arrow}
              aria-label="Następny okres"
              disabled={offset === 0}
              onClick={() => setOffset((n) => Math.min(0, n + 1))}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <section className="min-w-0 rounded-lg border border-[#29533e] bg-[#111c18] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#8df2b2]">
            <TrendingUp size={16} />
            Sprzedaż po zwrotach
          </h2>
          <AutoFitText
            className="mt-3 font-semibold leading-tight text-white tabular-nums"
            minFontSize={16}
            maxFontSize={32}
          >
            {formatPrice(cents / 100)}
          </AutoFitText>
        </section>
        <section className="min-w-0 rounded-lg border border-[#303744] bg-[#181d25] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#bfd7ff]">
            <ReceiptText size={16} />
            Opłacone zamówienia
          </h2>
          <p className="mt-3 text-[2rem] font-semibold leading-tight text-white tabular-nums">
            {count}
          </p>
        </section>
        {children}
      </div>
      {titles.size > 0 && (
        <details className="rounded-lg border border-white/15 p-4">
          <summary className="cursor-pointer">
            Liczba egzemplarzy w opłaconych zamówieniach przed zwrotami
          </summary>
          {[...titles]
            .sort((a, b) => b[1] - a[1])
            .map(([name, n]) => (
              <p className="mt-2 flex justify-between gap-4" key={name}>
                <span>{name.slice(1)}</span>
                <strong>{n}</strong>
              </p>
            ))}
        </details>
      )}
    </>
  );
}
