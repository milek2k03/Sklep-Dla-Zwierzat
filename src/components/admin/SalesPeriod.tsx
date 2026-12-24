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
  const previous = interval(today, period, offset - 1);
  const sum = (a: string, b: string) =>
    Object.entries(daily).reduce(
      (s, [date, row]) => (date >= a && date <= b ? s + row.cents : s),
      0,
    );
  const prior = sum(previous.from, previous.to);
  const delta = cents - prior;
  const first = from || Object.keys(daily).sort()[0] || today;
  const monthly = period === "Rok" || period === "Ogółem";
  const points = new Map<string, number>();
  const date = new Date(first + "T00:00:00Z");
  if (monthly) date.setUTCDate(1);
  while (date.toISOString().slice(0, 10) <= to) {
    const key = date.toISOString().slice(0, monthly ? 7 : 10);
    points.set(key, 0);
    if (monthly) date.setUTCMonth(date.getUTCMonth() + 1);
    else date.setUTCDate(date.getUTCDate() + 1);
  }
  for (const [date, value] of Object.entries(daily)) {
    if (date < first || date > to) continue;
    const key = date.slice(0, monthly ? 7 : 10);
    points.set(key, (points.get(key) ?? 0) + value.cents);
  }
  const max = Math.max(1, ...points.values());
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
      {(period !== "Ogółem" || count > 0) && (
        <section className="min-w-0 rounded-lg border border-white/15 bg-[#181d25] p-5">
          <h2>Sprzedaż po zwrotach</h2>
          {period !== "Ogółem" && (
            <p className="my-3 text-sm text-slate-300">
              Poprzedni okres ({previous.label}) · {formatPrice(prior / 100)}{" "}
              <strong
                className={delta < 0 ? "text-orange-300" : "text-emerald-300"}
              >
                {delta > 0 ? "+" : ""}
                {formatPrice(delta / 100)}{" "}
                {prior > 0
                  ? "(" + Math.round((delta / prior) * 100) + "%)"
                  : ""}
              </strong>
              {offset === 0 && period !== "Dzień"
                ? " · Bieżący okres jeszcze trwa"
                : ""}
            </p>
          )}
          {count > 0 ? (
            <div
              className="flex items-end gap-3 overflow-x-auto py-3"
              tabIndex={0}
              aria-label="Wartości sprzedaży"
            >
              {Array.from(points, ([key, n]) => (
                <div
                  key={key}
                  className="min-w-20 flex-1 text-center text-xs tabular-nums"
                >
                  <span>{formatPrice(n / 100)}</span>
                  <div className="my-2 flex h-24 items-end justify-center">
                    <div
                      className="w-full max-w-16 rounded-t bg-emerald-400"
                      style={{ height: (n / max) * 100 + "%", minHeight: 1 }}
                    />
                  </div>
                  {key.split("-").reverse().join(".")}
                </div>
              ))}
            </div>
          ) : (
            <p>Brak opłaconych zamówień w tym okresie.</p>
          )}
        </section>
      )}
      {titles.size > 0 && (
        <details className="rounded-lg border border-white/15 p-4">
          <summary className="cursor-pointer">
            Ranking e-booków · liczba egzemplarzy przed zwrotami
          </summary>
          {[...titles]
            .sort((a, b) => b[1] - a[1])
            .map(([name, n], rank) => (
              <p className="mt-2 flex justify-between gap-4" key={name}>
                <span>
                  {rank + 1}. {name.slice(1)}
                </span>
                <strong>{n}</strong>
              </p>
            ))}
        </details>
      )}
    </>
  );
}
