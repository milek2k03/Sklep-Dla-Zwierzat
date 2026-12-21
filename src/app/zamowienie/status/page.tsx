import type { Metadata } from "next";
import { ArrowRight, RotateCcw, Search } from "lucide-react";
import { downloadLinks } from "@/lib/downloads";
import { storeBrandName } from "@/lib/brand";

import { formatPrice } from "@/lib/format";
import { orderStatusLabels } from "@/lib/order-status";
import { expireUnpaidOrders } from "@/lib/orders/expire-unpaid";
import { checkRateLimit } from "@/lib/rate-limit";

import { getServerRequestClientIp } from "@/lib/security";
import { localMode } from "@/lib/local-admin";
import { hasSupabaseServiceEnv } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { Database } from "@/types/supabase";
import { createPublicReturnCaseAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Status zamówienia | ${storeBrandName}`,
};

type SearchParams = {
  order?: string | string[];
  email?: string | string[];
  caseSaved?: string | string[];
  caseError?: string | string[];
};

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type ReturnCaseRow = Database["public"]["Tables"]["return_cases"]["Row"];
type ReturnCaseItemRow =
  Database["public"]["Tables"]["return_case_items"]["Row"];

type PublicOrder = OrderRow & {
  order_items: OrderItemRow[];
  return_cases: Array<
    ReturnCaseRow & {
      return_case_items: ReturnCaseItemRow[];
    }
  >;
};

type OrderStatusPageProps = {
  searchParams: Promise<SearchParams>;
};

const returnTypeLabels: Record<ReturnCaseRow["case_type"], string> = {
  return: "Zwrot",
  claim: "Reklamacja",
  exchange: "Wymiana",
};

const returnStatusLabels: Record<ReturnCaseRow["status"], string> = {
  reported: "Zgłoszone",
  awaiting_package: "W trakcie weryfikacji",
  package_received: "Weryfikacja zakończona",
  accepted: "Zaakceptowane",
  rejected: "Odrzucone",
  closed: "Zamknięte",
};

export default async function OrderStatusPage({
  searchParams,
}: OrderStatusPageProps) {
  const resolvedSearchParams = await searchParams;
  const orderNumber = normalizeOrderNumber(resolvedSearchParams.order);
  const email = normalizeEmail(resolvedSearchParams.email);
  const caseSaved = normalizeBooleanParam(resolvedSearchParams.caseSaved);
  const caseError = normalizeMessageParam(resolvedSearchParams.caseError);
  const shouldSearch = Boolean(orderNumber && email);
  const lookupRateLimit = shouldSearch
    ? await checkRateLimit(`order-status:${await getServerRequestClientIp()}`, {
        limit: 20,
        windowMs: 15 * 60 * 1000,
      })
    : { allowed: true };
  const order =
    shouldSearch && lookupRateLimit.allowed
      ? await findOrder(orderNumber, email)
      : null;

  return (
    <section className="wrap paper account">
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <aside className="h-fit rounded-lg border border-[#eadfce] bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-[#9b6f39]">
            Sprawdzenie zamówienia
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#1f1f1f]">
            Status zamówienia
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#6d675f]">
            Wpisz numer zamówienia oraz adres e-mail podany przy zakupie.
          </p>

          <form
            action="/zamowienie/status"
            className="mt-6 space-y-4"
            method="get"
          >
            <label className="block text-sm font-semibold text-[#1f1f1f]">
              Numer zamówienia
              <input
                className="mt-2 min-h-12 w-full rounded-lg border border-[#ded2bf] bg-white px-4 text-base text-[#1f1f1f] outline-none transition focus:border-[#1f1f1f]"
                defaultValue={orderNumber}
                name="order"
                placeholder="np. SC-MR..."
                required
              />
            </label>
            <label className="block text-sm font-semibold text-[#1f1f1f]">
              E-mail
              <input
                className="mt-2 min-h-12 w-full rounded-lg border border-[#ded2bf] bg-white px-4 text-base text-[#1f1f1f] outline-none transition focus:border-[#1f1f1f]"
                defaultValue={email}
                name="email"
                placeholder="adres@email.pl"
                required
                type="email"
              />
            </label>
            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1f1f1f] px-5 text-sm font-semibold text-white transition hover:bg-[#34302d]"
              type="submit"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              Sprawdź status
            </button>
          </form>
        </aside>

        <div className="space-y-5">
          {caseSaved ? (
            <div className="rounded-lg border border-[#cce5d2] bg-[#f0faf2] p-4 text-sm font-semibold text-[#2f6b3f]">
              Zgłoszenie zostało zapisane. Status sprawy znajdziesz niżej na tej
              stronie.
            </div>
          ) : null}
          {caseError ? (
            <div className="rounded-lg border border-[#f2c5b8] bg-[#fff2ed] p-4 text-sm font-semibold text-[#b44927]">
              {caseError}
            </div>
          ) : null}
          {!hasSupabaseServiceEnv() && !localMode() ? (
            <MessageCard
              title="Moje e-booki"
              message="W podglądzie lokalnym historia zakupów jest wyłączona. Po opłaceniu zamówienia znajdziesz tu swoje pliki PDF."
            />
          ) : !shouldSearch ? (
            <MessageCard
              title="Wprowadź dane zamówienia"
              message="Po sprawdzeniu zobaczysz status płatności, dostępne pliki PDF i zgłoszenia."
            />
          ) : shouldSearch && !lookupRateLimit.allowed ? (
            <MessageCard
              title="Zbyt wiele prób"
              message="Spróbuj ponownie za chwilę. Ograniczamy liczbę sprawdzeń, żeby chronić dane zamówień."
            />
          ) : order ? (
            <OrderDetails order={order} />
          ) : (
            <MessageCard
              title="Nie znaleziono zamówienia"
              message="Sprawdź numer zamówienia i e-mail. Dla bezpieczeństwa pokazujemy dane tylko przy pełnej zgodności tych dwóch pól."
            />
          )}
        </div>
      </div>
    </section>
  );
}

async function findOrder(orderNumber: string, email: string) {
  if (!hasSupabaseServiceEnv() && !localMode()) {
    return null;
  }

  await expireUnpaidOrders();

  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
        *,
        order_items (*),
        return_cases (
          *,
          return_case_items (*)
        )
      `,
    )
    .eq("order_number", orderNumber)
    .eq("customer_email", email)
    .maybeSingle();

  if (error) {
    console.error("Order status lookup failed", error);
    return null;
  }

  return data as PublicOrder | null;
}

async function OrderDetails({ order }: { order: PublicOrder }) {
  const links = await downloadLinks(order);
  const sortedItems = [...order.order_items].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const sortedCases = [...order.return_cases].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  const reportedOrderItemIds = new Set(
    order.return_cases.flatMap((returnCase) =>
      returnCase.return_case_items.map((item) => item.order_item_id),
    ),
  );
  const availableReturnItems = sortedItems.filter(
    (item) => !reportedOrderItemIds.has(item.id),
  );
  const canCreateReturnCase = ["paid", "shipped"].includes(order.status);
  return (
    <article className="box">
      <h3>{order.order_number}</h3>
      <p>
        {orderStatusLabels[order.status]} · {formatPrice(order.total)}
      </p>
      {sortedItems.map((item) => (
        <p key={item.id}>
          {item.product_name} · {formatPrice(item.line_total)}
        </p>
      ))}
      {links.map((l) => (
        <p key={l.url}>
          <a href={l.url}>Pobierz {l.name} (PDF)</a>
        </p>
      ))}

      {sortedCases.map((c) => (
        <p key={c.id}>
          {returnTypeLabels[c.case_type]} · {returnStatusLabels[c.status]}
        </p>
      ))}
      <ReturnCaseRequestForm
        canCreate={canCreateReturnCase}
        email={order.customer_email}
        items={availableReturnItems}
        orderNumber={order.order_number}
      />
    </article>
  );
}
function ReturnCaseRequestForm({
  canCreate,
  email,
  items,
  orderNumber,
}: {
  canCreate: boolean;
  email: string;
  items: OrderItemRow[];
  orderNumber: string;
}) {
  if (!canCreate) {
    return (
      <p className="mt-3 rounded-lg bg-[#fbf6ed] p-4 text-sm leading-6 text-[#6d675f]">
        Zgłoszenie zwrotu, reklamacji lub wymiany będzie dostępne po opłaceniu
        zamówienia.
      </p>
    );
  }

  if (items.length === 0) {
    return (
      <p className="mt-3 rounded-lg bg-[#fbf6ed] p-4 text-sm leading-6 text-[#6d675f]">
        Wszystkie produkty z tego zamówienia mają już zgłoszoną sprawę.
      </p>
    );
  }

  return (
    <form
      action={createPublicReturnCaseAction}
      className="mt-4 rounded-lg border border-[#e6d4bd] bg-[#fffaf2] p-4 shadow-[0_14px_30px_rgba(80,55,30,0.08)]"
    >
      <input name="orderNumber" type="hidden" value={orderNumber} />
      <input name="email" type="hidden" value={email} />
      <div className="mb-4 flex flex-col gap-3 rounded-lg border border-[#eadfce] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1f1f1f] text-white">
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-semibold text-[#1f1f1f]">Nowe zgłoszenie</p>
            <p className="mt-1 text-sm leading-6 text-[#6d675f]">
              Wybierz typ sprawy, ilości produktów i opisz krótko problem.
            </p>
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-[220px_1fr]">
        <label className="block text-sm font-semibold text-[#1f1f1f]">
          Typ sprawy
          <select
            className="mt-2 min-h-12 w-full rounded-lg border border-[#ded2bf] bg-white px-3 text-base text-[#1f1f1f] outline-none transition focus:border-[#1f1f1f]"
            name="caseType"
            required
          >
            <option value="return">Zwrot</option>
            <option value="claim">Reklamacja</option>
            <option value="exchange">Wymiana</option>
          </select>
        </label>
        <div className="rounded-lg border border-[#eadfce] bg-white p-3">
          <p className="text-sm font-semibold text-[#1f1f1f]">
            Produkty objęte sprawą
          </p>
          <p className="mt-1 text-xs leading-5 text-[#6d675f]">
            Wpisz ilość przy produktach, które chcesz zgłosić. Wpisz 0 przy
            pozostałych.
          </p>
          <div className="mt-3 space-y-2">
            {items.map((item) => (
              <label
                className="grid gap-3 rounded-lg bg-[#fffaf2] p-3 text-sm sm:grid-cols-[1fr_110px] sm:items-center"
                key={item.id}
              >
                <span>
                  <span className="block font-semibold text-[#1f1f1f]">
                    {item.product_name}
                  </span>
                  <span className="mt-1 block text-xs text-[#6d675f]">
                    W zamówieniu: {item.quantity} • wartość:{" "}
                    {formatPrice(item.line_total)}
                  </span>
                </span>
                <input
                  className="min-h-11 w-full rounded-lg border border-[#ded2bf] bg-white px-3 text-base text-[#1f1f1f] outline-none transition focus:border-[#1f1f1f]"
                  defaultValue={0}
                  max={item.quantity}
                  min={0}
                  name={`quantity:${item.id}`}
                  type="number"
                />
              </label>
            ))}
          </div>
        </div>
        <label className="block text-sm font-semibold text-[#1f1f1f] md:col-span-2">
          Opis sprawy
          <textarea
            className="mt-2 min-h-28 w-full rounded-lg border border-[#ded2bf] bg-white px-4 py-3 text-base text-[#1f1f1f] outline-none transition focus:border-[#1f1f1f]"
            maxLength={1200}
            name="customerMessage"
            placeholder="Opisz krótko powód zwrotu, reklamacji albo wymiany."
            required
          />
        </label>
      </div>
      <button
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#e86f2c] px-6 text-sm font-semibold text-white shadow-[0_14px_28px_rgba(232,111,44,0.22)] transition hover:-translate-y-0.5 hover:bg-[#cf5f25] sm:w-auto"
        type="submit"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        Zgłoś sprawę
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}

function MessageCard({ title, message }: { title: string; message: string }) {
  return (
    <div className="rounded-lg border border-[#eadfce] bg-white p-8 shadow-sm">
      <h2 className="text-2xl font-semibold tracking-tight text-[#1f1f1f]">
        {title}
      </h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6d675f]">
        {message}
      </p>
    </div>
  );
}

function normalizeOrderNumber(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;

  return rawValue?.trim().toUpperCase().slice(0, 80) ?? "";
}

function normalizeEmail(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;

  return rawValue?.trim().toLowerCase().slice(0, 160) ?? "";
}

function normalizeBooleanParam(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;

  return rawValue === "1";
}

function normalizeMessageParam(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;

  return rawValue?.trim().slice(0, 240) ?? "";
}
