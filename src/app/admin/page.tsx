import { getAdminProducts } from "@/lib/products";
import { canBuyBook } from "@/lib/inventory";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ClipboardCheck,
  Eye,
  PackageCheck,
  RotateCcw,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import {ResendBook} from "@/components/admin/ResendBook"
import { SalesPeriod } from "@/components/admin/SalesPeriod";
import { AutoFitText } from "@/components/admin/AutoFitText";
import { AdminOrderStatusSelect } from "@/components/admin/AdminOrderStatusSelect";
import { AdminRefundButton } from "@/components/admin/AdminRefundButton";
import { storeBrandName } from "@/lib/brand";
import { deliveryOptions, getShippingCarrierForDeliveryMethod } from "@/lib/delivery";
import { formatPercent, formatPrice } from "@/lib/format";
import {
  orderStatusLabels,
  type OrderStatus,
} from "@/lib/order-status";
import { expireUnpaidOrders } from "@/lib/orders/expire-unpaid";
import { getProductBySlug } from "@/lib/products";
import { getAdminSession } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/supabase";

export const metadata: Metadata = {
  title: `Panel admina | ${storeBrandName}`,
};

export const dynamic = "force-dynamic";

const unregisteredActivityQuarterlyLimit2026 = 10813.5;
const limitWarningRatio = 0.8;
const ordersPerPage = 5;
const ordersControlsAnchor = "admin-orders-controls";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"] & {
  order_items: Database["public"]["Tables"]["order_items"]["Row"][];
  order_events: Database["public"]["Tables"]["order_events"]["Row"][];
};
type ReturnCaseRow = Database["public"]["Tables"]["return_cases"]["Row"];
type FinancialOrderRow = {order_items?:{product_name:string;quantity:number}[]} & Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  | "created_at"
  | "delivery_cost"
  | "discount_total"
  | "id"
  | "order_number"
  | "delivery_method"
  | "customer_email_sent_at"
  | "paid_at"
  | "refund_delivery_total"
  | "refund_total"
  | "refunded_at"
  | "status"
  | "stripe_refund_id"
  | "subtotal"
  | "total"
  | "updated_at"
>;
type FinancialReturnCaseRow = Pick<
  ReturnCaseRow,
  | "approved_refund_amount"
  | "approved_delivery_refund_amount"
  | "created_at"
  | "order_id"
  | "refunded_at"
  | "updated_at"
>;
type DashboardCustomerReturn = {
  amount: number;
  date: string;
  orderId: string;
};

type AdminPageProps = {
  searchParams: Promise<{
    page?: string | string[];
    q?: string | string[];
    status?: string | string[];
  }>;
};

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const adminSession = await getAdminSession();

  if (adminSession.status === "unauthenticated") {
    redirect("/admin/login");
  }

  if (adminSession.status === "unconfigured") {
    return (
      <AdminNotice
        title="Supabase nie jest skonfigurowany"
        text="Ustaw NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY oraz SUPABASE_SECRET_KEY w .env.local, a potem uruchom migrację SQL."
      />
    );
  }

  if (adminSession.status === "forbidden") {
    return (
      <AdminNotice
        title="Brak dostępu do panelu"
        text="Jesteś zalogowany, ale Twoje konto nie ma roli admina w tabeli admin_profiles."
      />
    );
  }

  const resolvedSearchParams = await searchParams;
  const orderSearch = normalizeOrderSearch(resolvedSearchParams.q);
  const statusFilter = normalizeOrderStatus(resolvedSearchParams.status);
  const currentPage = normalizePage(resolvedSearchParams.page);
  const ordersFrom = (currentPage - 1) * ordersPerPage;
  const ordersTo = ordersFrom + ordersPerPage - 1;
  const hasFilters = Boolean(orderSearch);
  await expireUnpaidOrders();
  const supabase = await createSupabaseServerClient();
  let ordersQuery = supabase
    .from("orders")
    .select("*, order_items(*), order_events(*)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(ordersFrom, ordersTo);

  if (orderSearch) ordersQuery = ordersQuery.or(orderSearchFilter(orderSearch));
  if (statusFilter === "refunded") ordersQuery = ordersQuery.or(refundFilter);
  else if (statusFilter !== "all") ordersQuery = ordersQuery.eq("status", statusFilter);

  const [statusCounts, dashboard, ordersResult] = await Promise.all([
    getStatusCounts(orderSearch),
    getAdminDashboardData(),
    ordersQuery,
  ]);
  const { data, error, count } = ordersResult;
  const orders = (data ?? []) as OrderRow[];
  const totalOrders = count ?? orders.length;
  const totalPages = Math.max(1, Math.ceil(totalOrders / ordersPerPage));
  const pageStart = totalOrders > 0 ? ordersFrom + 1 : 0;
  const pageEnd = totalOrders > 0 ? Math.min(ordersFrom + orders.length, totalOrders) : 0;

  if (!error && totalOrders > 0 && currentPage > totalPages) {
    redirect(
      buildAdminHref({
        page: totalPages,
        q: orderSearch,
        status: statusFilter ?? undefined,
      }),
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <h1 className="sr-only">Sprzedaż i zamówienia</h1>
      {adminSession.userId === "local" && (
        <p className="mb-4 text-sm text-slate-300">Panel lokalny · Płatności i zwroty są symulowane.</p>
      )}

      {error ? (
        <div className="mt-6 rounded-lg border border-[#f3cbbd] bg-[#fff1e8] p-5 text-sm text-[#a64022]">
          Nie udało się pobrać zamówień. Sprawdź migrację SQL i polityki RLS.
        </div>
      ) : null}

      <AdminDashboard dashboard={dashboard} />

      <section id={ordersControlsAnchor} className="mt-6 scroll-mt-6 rounded-lg border border-[#eee7db] bg-white p-3 shadow-sm sm:p-5">
        <h2 className="mb-3 text-xl font-semibold">Zamówienia</h2>
        <div className="flex flex-wrap gap-2">
          {orderTabs.map(({ status, label }) => (
            <StatusFilterLink
              key={status}
              href={buildAdminOrdersPageHref({ q: orderSearch, status, page: 1 })}
              isActive={statusFilter === status}
              label={label}
              count={statusCounts[status]}
              status={status === "paid" || status === "cancelled" ? status : undefined}
            />
          ))}
        </div>
        <form action={`/admin#${ordersControlsAnchor}`} className="mt-4 flex flex-wrap items-center gap-2">
          <input type="hidden" name="status" value={statusFilter} />
          <label className="relative min-w-0 basis-full sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input key={orderSearch} id="admin-order-search" name="q" type="search" maxLength={80}
              defaultValue={orderSearch} aria-label="Numer zamówienia, e-mail lub imię i nazwisko klienta"
              placeholder="Numer, e-mail lub nazwisko" className="field-input min-h-11 py-2! pl-10!" />
          </label>
          <button type="submit" className="min-h-11 rounded-md bg-[#f4a261] px-5 text-sm font-semibold text-[#15171b] hover:bg-[#ffb779]">Szukaj</button>
          {orderSearch && (
            <Link href={buildAdminOrdersPageHref({status: statusFilter, page: 1, q: ""})}
              className="inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold">
              <X className="h-4 w-4" aria-hidden="true" /> Wyczyść
            </Link>
          )}
        </form>
      </section>

      <div className="mt-6 overflow-hidden rounded-lg border border-[#eee7db] bg-white shadow-sm">
        {orders.length === 0 ? (
          <div className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f5efe5] text-[#b65320]">
              <PackageCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-xl font-semibold text-[#1f1f1f]">
              {hasFilters ? "Nie znaleziono zamówień" : "Brak zamówień"}
            </h2>
            <p className="mt-2 text-sm text-[#6d675f]">
              {hasFilters
                ? "Zmień filtry lub wyczyść wyszukiwanie."
                : "W tej kategorii nie ma jeszcze zamówień."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#eee7db]">
            {orders.map((order) => {
              const latestEvent = getLatestOrderEvent(order.order_events);

              return (
                <article key={order.id} className="p-4 sm:p-5">
                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(260px,1fr)_160px_170px] xl:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold text-[#1f1f1f]">
                          {order.order_number}
                        </h2>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f7f1e8] px-3 py-1 text-xs font-semibold text-[#6d675f]">
                          <span
                            className={[
                              "h-2.5 w-2.5 rounded-full",
                              getStatusDotClassName(order.status),
                            ].join(" ")}
                            aria-hidden="true"
                          />
                          {orderStatusLabels[order.status]}
                        </span>
                      </div>
                      <p className="mt-2 truncate text-sm font-medium text-[#1f1f1f]">
                        {order.customer_full_name}
                      </p>
                      <p className="mt-1 truncate text-sm text-[#6d675f]">
                        {order.customer_email}
                      </p>
                      <p className="mt-1 text-xs text-[#7a746d]">
                        {new Date(order.created_at).toLocaleString("pl-PL")}
                      </p>
                    </div>

                    <div className="min-w-0 rounded-lg bg-[#fffdf8] px-3 py-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-[#8a8177]">
                        Produkty
                      </p>
                      <p className="mt-1 truncate text-sm font-semibold text-[#1f1f1f]">
                        {formatOrderItemsPreview(order.order_items)}
                      </p>
                      {latestEvent ? (
                        <p className="mt-2 truncate text-xs text-[#7a746d]">
                          Ostatnio: {formatOrderEvent(latestEvent)}
                        </p>
                      ) : null}
                    </div>

                    <div className="rounded-lg bg-[#1f1f1f] px-4 py-3 text-white xl:text-right">
                      <p className="text-xs text-white/62">Razem</p>
                      <p className="mt-1 text-xl font-semibold">
                        {formatPrice(Number(order.total))}
                      </p>
                      {Number(order.discount_total) > 0 ? (
                        <p className="mt-1 text-xs text-white/68">
                          Rabat: -{formatPrice(Number(order.discount_total))}
                        </p>
                      ) : null}
                    </div>

                    <div className="text-sm text-[#6d675f] xl:text-right">
                      <p className="font-semibold text-[#1f1f1f]">
                        {order.shipping_carrier ??
                          getShippingCarrierForDeliveryMethod(order.delivery_method) ??
                          getAdminDeliveryName(order.delivery_method)}
                      </p>
                      {order.tracking_number ? (
                        <p className="mt-1">
                          {order.tracking_url ? (
                            <a
                              href={order.tracking_url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-semibold text-[#1f1f1f] underline-offset-4 hover:underline"
                            >
                              {order.tracking_number}
                            </a>
                          ) : (
                            <span className="font-semibold text-[#1f1f1f]">
                              {order.tracking_number}
                            </span>
                          )}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-[#8a8177]">
                          {order.delivery_method==="pdf"?"E-book":"Brak trackingu"}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 lg:grid-cols-[380px_minmax(0,1fr)]">
                    <details className="group overflow-hidden rounded-lg border border-transparent bg-transparent">
                      <AdminDetailsSummary
                        actionLabel="Otwórz obsługę"
                        description="Status i zwrot"
                        icon={ClipboardCheck}
                        title="Obsługa zamówienia"
                        variant="primary"
                      />
                      <div className="rounded-b-lg border border-t-0 border-[#eee7db] bg-white p-4">
                        <AdminOrderStatusSelect
                          deliveryMethod={order.delivery_method}
                          orderId={order.id}
                          status={order.status}
                          shippingCarrier={order.shipping_carrier}
                          trackingNumber={order.tracking_number}
                          trackingUrl={order.tracking_url}
                        />
                        {order.status==="paid" && order.delivery_method==="pdf" && order.stripe_payment_intent_id && !order.refund_total && !order.refunded_at && !order.stripe_refund_id && <ResendBook id={order.id}/>}
                        {order.status === "paid" &&
                        order.payment_method === "stripe" &&
                        order.stripe_payment_intent_id &&
                        !order.stripe_refund_id ? (
                          <AdminRefundButton
                            orderId={order.id}
                            orderNumber={order.order_number}
                          />
                        ) : null}
                        {order.status === "paid" || order.status === "shipped" ? (
                          <Link
                            href={`/admin/returns?order=${order.id}`}
                            className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-[#d7cab9] bg-white px-4 text-sm font-semibold text-[#1f1f1f] transition hover:border-[#f4a261] hover:bg-[#fff7e8] focus:outline-none focus:ring-2 focus:ring-[#f4a261]/40"
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            Zwrot / reklamacja
                          </Link>
                        ) : null}
                      </div>
                    </details>

                    <details className="group overflow-hidden rounded-lg border border-transparent bg-transparent">
                      <AdminDetailsSummary
                        actionLabel="Otwórz szczegóły"
                        description="E-booki i historia zamówienia"
                        icon={Eye}
                        title="Szczegóły"
                        variant="secondary"
                      />
                      <div className="grid gap-4 rounded-b-lg border border-t-0 border-[#eee7db] bg-white p-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                        <div className="rounded-lg bg-[#fffdf8] p-4">
                          <p className="text-sm font-semibold text-[#1f1f1f]">
                            Produkty
                          </p>
                          <div className="mt-3 space-y-2">
                            {order.order_items.map((item) => (
                              <div
                                key={item.id}
                                className="flex justify-between gap-3 text-sm text-[#6d675f]"
                              >
                                <span className="min-w-0">
                                  <span className="block text-[#1f1f1f]">
                                    {item.product_name} × {item.quantity}
                                  </span>
                                  <span className="mt-1 block text-xs">
                                    ID: {getOrderItemProductId(item.product_slug)}
                                  </span>
                                </span>
                                <span className="font-semibold text-[#1f1f1f]">
                                  {formatPrice(Number(item.line_total))}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="rounded-lg bg-[#fffdf8] p-4 text-sm text-[#6d675f]">
                          <p className="font-semibold text-[#1f1f1f]">{order.delivery_method==="pdf"?"Dostęp cyfrowy":"Dostawa"}</p>
                          <p className="mt-2">
                            {getAdminDeliveryName(order.delivery_method)}
                          </p>
                          <p className="mt-1">{order.delivery_address}</p>
                          {order.pickup_point ? (
                            <p className="mt-1">Punkt: {order.pickup_point}</p>
                          ) : null}
                          {order.shipping_carrier || order.tracking_number ? (
                            <div className="mt-3 border-t border-[#eee7db] pt-3">
                              <p>
                                Przewoźnik:{" "}
                                <span className="font-semibold text-[#1f1f1f]">
                                  {order.shipping_carrier ?? "-"}
                                </span>
                              </p>
                              <p className="mt-1">
                                Tracking:{" "}
                                {order.tracking_url ? (
                                  <a
                                    href={order.tracking_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-semibold text-[#1f1f1f] underline-offset-4 hover:underline"
                                  >
                                    {order.tracking_number ?? order.tracking_url}
                                  </a>
                                ) : (
                                  <span className="font-semibold text-[#1f1f1f]">
                                    {order.tracking_number ?? "-"}
                                  </span>
                                )}
                              </p>
                              {order.shipped_at ? (
                                <p className="mt-1">
                                  Wysłano:{" "}
                                  {new Date(order.shipped_at).toLocaleString("pl-PL")}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                          {order.discount_code ? (
                            <p className="mt-3 border-t border-[#eee7db] pt-3">
                              Kod rabatowy:{" "}
                              <span className="font-semibold text-[#1f1f1f]">
                                {order.discount_code}
                              </span>
                            </p>
                          ) : null}
                          {order.stripe_refund_id ? (
                            <div className="mt-3 border-t border-[#eee7db] pt-3">
                              <p>
                                Zwrot Stripe:{" "}
                                <span className="font-semibold text-[#1f1f1f]">
                                  {order.stripe_refund_id}
                                </span>
                              </p>
                              {order.refunded_at ? (
                                <p className="mt-1">
                                  Zwrócono:{" "}
                                  {new Date(order.refunded_at).toLocaleString(
                                    "pl-PL",
                                  )}
                                </p>
                              ) : null}
                              {order.refund_reason ? (
                                <p className="mt-1">Powód: {order.refund_reason}</p>
                              ) : null}
                            </div>
                          ) : null}
                          {order.notes ? (
                            <p className="mt-3 border-t border-[#eee7db] pt-3">
                              {order.notes}
                            </p>
                          ) : null}
                        </div>

                        {order.order_events.length > 0 ? (
                          <div className="rounded-lg bg-[#fffdf8] p-4 text-sm xl:col-span-2">
                            <p className="font-semibold text-[#1f1f1f]">
                              Historia
                            </p>
                            <ol className="mt-3 grid gap-2 lg:grid-cols-2">
                              {getChronologicalOrderEvents(order.order_events).map(
                                (event, eventIndex) => (
                                  <li
                                    key={event.id}
                                    className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 rounded-lg border border-[#eee7db] bg-white p-3"
                                  >
                                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f4a261] text-sm font-semibold text-[#11151b]">
                                      {eventIndex + 1}
                                    </span>
                                    <span className="min-w-0">
                                      <span className="block font-medium text-[#1f1f1f]">
                                        {formatOrderEvent(event)}
                                      </span>
                                      <span className="mt-1 block text-xs text-[#7a746d]">
                                        {new Date(event.created_at).toLocaleString(
                                          "pl-PL",
                                        )}{" "}
                                        • {formatEventActor(event.actor_type)}
                                      </span>
                                    </span>
                                  </li>
                                ),
                              )}
                            </ol>
                          </div>
                        ) : null}
                      </div>
                    </details>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {totalPages > 1 ? (
        <AdminOrdersPagination
          currentPage={currentPage}
          pageEnd={pageEnd}
          pageStart={pageStart}
          q={orderSearch}
          status={statusFilter}
          totalOrders={totalOrders}
          totalPages={totalPages}
        />
      ) : null}
    </section>
  );
}

function AdminDetailsSummary({
  actionLabel,
  description,
  icon: Icon,
  title,
  variant,
}: {
  actionLabel: string;
  description: string;
  icon: LucideIcon;
  title: string;
  variant: "primary" | "secondary";
}) {
  const isPrimary = variant === "primary";

  return (
    <summary
      className={[
        "flex min-h-[76px] cursor-pointer list-none select-none items-center justify-between gap-4 rounded-lg border-2 px-4 py-3 text-left shadow-lg transition hover:-translate-y-0.5 active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#11151b] group-open:rounded-b-none marker:hidden [&::-webkit-details-marker]:hidden",
        isPrimary
          ? "border-[#ffb06f] bg-[#f4a261] text-[#11151b] shadow-[0_16px_34px_rgba(244,162,97,0.28)] hover:bg-[#ffb06f] focus:ring-[#f4a261]/60 group-open:bg-[#ffb06f]"
          : "border-[#344252] bg-[#151b22] text-white shadow-[0_16px_34px_rgba(0,0,0,0.28)] hover:border-[#f4a261] hover:bg-[#1b232d] focus:ring-[#f4a261]/50 group-open:border-[#f4a261] group-open:bg-[#111820] group-open:text-white group-open:shadow-[0_0_0_1px_rgba(244,162,97,0.35),0_18px_38px_rgba(0,0,0,0.32)]",
      ].join(" ")}
    >
      <span className="flex min-w-0 items-center gap-3">
        <span
          className={[
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ring-1",
            isPrimary
              ? "bg-[#11151b] text-white ring-[#11151b]"
              : "bg-[#f4a261] text-[#11151b] ring-[#f4a261]",
          ].join(" ")}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-semibold leading-5">
            {title}
          </span>
          <span
            className={[
              "mt-1.5 block text-sm font-semibold leading-5",
              isPrimary ? "text-[#4b2f18]" : "text-[#b8c7d9] group-open:text-[#f4c28e]",
            ].join(" ")}
          >
            {description}
          </span>
        </span>
      </span>
      <span
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#11151b] px-4 text-sm font-semibold text-white shadow-sm transition"
      >
        <span className="group-open:hidden">{actionLabel}</span>
        <span className="hidden group-open:inline">Zamknij</span>
        <ChevronDown
          className="h-4 w-4 transition group-open:rotate-180"
          aria-hidden="true"
        />
      </span>
    </summary>
  );
}

function AdminDashboard({
  dashboard,
}: {
  dashboard: Awaited<ReturnType<typeof getAdminDashboardData>>;
}) {
  const activity = dashboard.unregisteredActivity;
  const actions = [
    ...dashboard.missingEmails.map(order => ({
      label: "Brak potwierdzenia wysyłki e-maila",
      detail: order.order_number,
      href: buildAdminOrdersPageHref({page:1, q:order.order_number, status:"paid"}),
    })),
    ...(dashboard.openReturnCasesCount ? [{
      label: "Otwarte zwroty i reklamacje",
      detail: String(dashboard.openReturnCasesCount),
      href: "/admin/returns",
    }] : []),
    ...dashboard.incompleteBooks.map(book => ({
      label: book.name,
      detail: "Uzupełnij " + [
        !book.hasPdf && "PDF",
        !book.imageUrl && "okładkę",
        !(book.price > 0) && "cenę",
      ].filter(Boolean).join(", "),
      href: "/admin/products?edit=" + encodeURIComponent(book.id),
    })),
  ];

  return (
    <div className="space-y-4">
      {actions.length > 0 && (
        <section className="rounded-lg border border-[#f4a261]/40 bg-[#191c22] p-4">
          <h2 className="text-lg font-semibold text-white">Wymaga uwagi</h2>
          <ul className="mt-2 divide-y divide-white/10">
            {actions.map(action => (
              <li key={action.href}>
                <Link href={action.href} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm [overflow-wrap:anywhere] hover:underline">
                  <span className="font-semibold text-white">{action.label}</span>
                  <span className="text-[#f4b57f]">{action.detail} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <SalesPeriod daily={dashboard.financials} today={activity.today}>
        <section className="min-w-0 rounded-lg border border-[#53462d] bg-[#1d1b16] p-5 sm:col-span-2 xl:col-span-1">
          <h2 className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-[#f6cf84]">
            Limit na bieżący kwartał
            {activity.quarterLimit > 0 && <span>{activity.usagePercent}</span>}
          </h2>
          <AutoFitText className="mt-3 font-semibold leading-tight text-white tabular-nums" minFontSize={16} maxFontSize={32}>
            {formatPrice(activity.quarterRevenue)}
          </AutoFitText>
          {activity.quarterLimit > 0 && (
            <>
              <progress aria-label="Wykorzystanie limitu kwartalnego" className="mt-2 block h-1.5 w-full accent-[#f4a261]" max={activity.quarterLimit} value={Math.min(activity.quarterLimit,activity.quarterRevenue)} />
              <p className="mt-2 text-sm text-slate-300">
                Pozostało {formatPrice(activity.remaining)} z {formatPrice(activity.quarterLimit)}
              </p>
            </>
          )}
          {activity.warning && <p className="mt-2 text-sm text-[#ffd18b]">{activity.warning}</p>}
        </section>
      </SalesPeriod>
    </div>
  );
}

function normalizeOrderSearch(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;

  return rawValue?.trim().slice(0, 80) ?? "";
}

const orderTabs = [
  { status: "paid", label: "Opłacone" },
  { status: "all", label: "Wszystkie" },
  { status: "cancelled", label: "Anulowane" },
  { status: "refunded", label: "Zwrócone" },
] as const;
type OrderFilter = (typeof orderTabs)[number]["status"];

function normalizeOrderStatus(value: string | string[] | undefined): OrderFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return orderTabs.find(tab => tab.status === raw)?.status ?? "paid";
}

const refundFilter = "refund_total.gt.0,refunded_at.not.is.null,stripe_refund_id.not.is.null";

function orderSearchFilter(search: string) {
  const term = search.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replace(/[%_*]/g, "\\$&");
  return ["order_number", "customer_email", "customer_full_name"]
    .map(column => column + '.ilike."%' + term + '%"')
    .join(",");
}

function normalizePage(value: string | string[] | undefined) {
  const rawValue = Array.isArray(value) ? value[0] : value;
  const page = Number(rawValue);

  return Number.isInteger(page) && page > 0 ? page : 1;
}

function buildAdminHref({
  page,
  q,
  status,
}: {
  page?: number;
  q?: string;
  status?: OrderFilter;
}) {
  const params = new URLSearchParams();

  if (q) {
    params.set("q", q);
  }

  if (status) {
    params.set("status", status);
  }

  if (page && page > 1) {
    params.set("page", String(page));
  }

  const queryString = params.toString();

  return queryString ? `/admin?${queryString}` : "/admin";
}

function buildAdminOrdersPageHref({
  page,
  q,
  status,
}: {
  page?: number;
  q?: string;
  status?: OrderFilter;
}) {
  return `${buildAdminHref({ page, q, status })}#${ordersControlsAnchor}`;
}

async function getStatusCounts(orderSearch: string) {
  const supabase = await createSupabaseServerClient();
  const counts = await Promise.all(orderTabs.map(async ({status}) => {
    let query = supabase.from("orders").select("id", {count: "exact", head: true});
    if (orderSearch) query = query.or(orderSearchFilter(orderSearch));
    if (status === "refunded") query = query.or(refundFilter);
    else if (status !== "all") query = query.eq("status", status);
    const {count} = await query;
    return [status, count ?? 0] as const;
  }));
  return Object.fromEntries(counts) as Record<OrderFilter, number>;
}
async function getAdminDashboardData() {
  const supabase = await createSupabaseServerClient();
  const [
    openReturnCasesResult,
    books,
    financialOrdersResult,
    returnLossResult,
  ] =
    await Promise.all([
      supabase
        .from("return_cases")
        .select("id", { count: "exact", head: true })
        .neq("status", "closed"),
      getAdminProducts(),
      supabase
        .from("orders")
        .select("id, order_number, delivery_method, customer_email_sent_at, status, created_at, paid_at, subtotal, discount_total, delivery_cost, total, refund_total, refund_delivery_total, stripe_refund_id, refunded_at, updated_at, order_items(product_name,quantity)"),
      supabase
        .from("return_cases")
        .select("order_id, approved_refund_amount, approved_delivery_refund_amount, created_at, updated_at, refunded_at"),
    ]);
  const financialOrders = (financialOrdersResult.data ?? []) as FinancialOrderRow[];
  const returnCases = (returnLossResult.data ?? []) as FinancialReturnCaseRow[];
  const customerReturns = getDashboardCustomerReturns(financialOrders, returnCases);
  return {
    financials: getFinancialDashboardSummary(financialOrders, customerReturns),
    unregisteredActivity: getUnregisteredActivityDashboardSummary(
      financialOrders,
      customerReturns,
    ),
    openReturnCasesCount: openReturnCasesResult.count ?? 0,
    missingEmails: financialOrders.filter(order =>
      order.status === "paid" && order.delivery_method === "pdf" &&
      !order.customer_email_sent_at && !order.refunded_at &&
      Date.parse(order.paid_at ?? order.updated_at) <= Date.now() - 5 * 60_000
    ),
    incompleteBooks: books.filter(book=>book.isActive!==false && !canBuyBook(book)),
  };
}

function getFinancialDashboardSummary(orders: FinancialOrderRow[], returns: DashboardCustomerReturn[]) {
  const paid = orders.filter(isDashboardRevenueOrder);
  const refunds = new Map<string, number>();
  for (const record of returns) {
    refunds.set(record.orderId, (refunds.get(record.orderId) ?? 0) + record.amount);
  }
  const daily: Record<string, { cents: number; count: number; titles: Record<string,number> }> = {};
  for (const order of paid) {
    const day = getWarsawDateKey(new Date(order.paid_at ?? order.created_at));
    const bucket = daily[day] ??= { cents: 0, count: 0, titles:{} };
    for(const item of order.order_items??[]){const key=":"+item.product_name;bucket.titles[key]=(bucket.titles[key]??0)+item.quantity}
    const refunded = Math.max(Number(order.refund_total ?? 0), refunds.get(order.id) ?? 0);
    bucket.cents += Math.round(Math.max(0, Number(order.total) - refunded) * 100);
    bucket.count++;
  }
  return daily;
}

function getUnregisteredActivityDashboardSummary(
  orders: FinancialOrderRow[],
  customerReturns: DashboardCustomerReturn[],
) {
  const today = getWarsawDateKey(new Date());
  const currentQuarter = getDatePeriod(`${today}T00:00:00.000Z`, "quarter");
  const quarterRevenue =
    getDashboardPeriodNetRevenueBuckets(orders, customerReturns, "quarter").get(
      currentQuarter,
    ) ?? 0;
  const [year] = currentQuarter.split("-Q");
  const quarterLimit =
    year === "2026" ? unregisteredActivityQuarterlyLimit2026 : 0;
  const usageRatio = quarterLimit > 0 ? quarterRevenue / quarterLimit : 0;
  const remaining = Math.max(0, quarterLimit - quarterRevenue);

  return {
    today,
    quarterLimit,
    quarterRevenue,
    remaining,
    usagePercent: formatPercent(usageRatio),
    warning:
      quarterLimit === 0
        ? "Sprawdź i ustaw aktualny limit dla tego roku."
        : quarterRevenue > quarterLimit
          ? "Limit kwartalny został przekroczony. Sprawdź obowiązek rejestracji działalności."
          : usageRatio >= limitWarningRatio
            ? "Zbliżasz się do limitu kwartalnego działalności nierejestrowanej."
          : null,
  };
}

function getDashboardCustomerReturns(
  orders: FinancialOrderRow[],
  returnCases: FinancialReturnCaseRow[],
) {
  const returnCaseOrderIds = new Set(
    returnCases.map((returnCase) => returnCase.order_id),
  );
  const returnCaseRecords = returnCases.map((returnCase) => ({
    amount: money(Number(returnCase.approved_refund_amount)),
    date: getDashboardReturnDate(returnCase),
    orderId: returnCase.order_id,
  }));
  const directOrderRefunds = orders
    .filter(
      (order) => (order.stripe_refund_id || order.refunded_at || Number(order.refund_total) > 0) && !returnCaseOrderIds.has(order.id),
    )
    .map((order) => ({
      amount: getDashboardOrderRefundAmount(order),
      date: order.refunded_at ?? order.updated_at,
      orderId: order.id,
    }));

  return [...returnCaseRecords, ...directOrderRefunds];
}

function getDashboardPeriodNetRevenueBuckets(
  orders: FinancialOrderRow[],
  customerReturns: DashboardCustomerReturn[],
  periodType: "month" | "quarter",
) {
  const salesBuckets = getDashboardOrderRevenueBuckets(orders, periodType);
  const returnBuckets = getDashboardReturnBuckets(customerReturns, periodType);
  const periods = [
    ...new Set([...salesBuckets.keys(), ...returnBuckets.keys()]),
  ].sort();
  const buckets = new Map<string, number>();

  periods.forEach((period) => {
    buckets.set(
      period,
      money(
        Math.max(
          0,
          (salesBuckets.get(period) ?? 0) - (returnBuckets.get(period) ?? 0),
        ),
      ),
    );
  });

  return buckets;
}

function getDashboardOrderRevenueBuckets(
  orders: FinancialOrderRow[],
  periodType: "month" | "quarter",
) {
  return orders.filter(isDashboardRevenueOrder).reduce((buckets, order) => {
    const period = getDatePeriod(order.paid_at ?? order.created_at, periodType);
    buckets.set(period, money((buckets.get(period) ?? 0) + Number(order.total)));

    return buckets;
  }, new Map<string, number>());
}

function getDashboardReturnBuckets(
  customerReturns: DashboardCustomerReturn[],
  periodType: "month" | "quarter",
) {
  return customerReturns.reduce((buckets, record) => {
    const period = getDatePeriod(record.date, periodType);
    buckets.set(period, money((buckets.get(period) ?? 0) + record.amount));

    return buckets;
  }, new Map<string, number>());
}

function isDashboardRevenueOrder(
  order: Pick<FinancialOrderRow, "paid_at" | "status">,
) {
  return Boolean(order.paid_at) || ["paid", "shipped"].includes(order.status);
}

function getDashboardOrderRefundAmount(order: FinancialOrderRow) {
  const refundTotal = Number(order.refund_total);

  if (Number.isFinite(refundTotal) && refundTotal > 0) {
    return money(refundTotal);
  }

  return money(
    Math.max(0, Number(order.subtotal) - Number(order.discount_total)) +
      Number(order.delivery_cost),
  );
}

function getDashboardReturnDate(
  returnCase: Pick<
    FinancialReturnCaseRow,
    "created_at" | "refunded_at" | "updated_at"
  >,
) {
  return returnCase.refunded_at ?? returnCase.updated_at ?? returnCase.created_at;
}

function AdminOrdersPagination({
  currentPage,
  pageEnd,
  pageStart,
  q,
  status,
  totalOrders,
  totalPages,
}: {
  currentPage: number;
  pageEnd: number;
  pageStart: number;
  q: string;
  status: OrderFilter;
  totalOrders: number;
  totalPages: number;
}) {
  const pages = getPaginationPages(currentPage, totalPages);

  return (
    <nav
      aria-label="Strony zamówień"
      className="mt-4 rounded-lg border border-[#26313c] bg-[#111820] p-4 shadow-lg shadow-black/20"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-sm font-semibold text-[#cbd6df]">
          Pokazuję {pageStart}-{pageEnd} z {totalOrders} zamówień w tym widoku.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {currentPage > 1 ? (
            <Link
              href={buildAdminOrdersPageHref({
                page: currentPage - 1,
                q,
                status: status ?? undefined,
              })}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#344252] bg-[#151b22] px-4 text-sm font-semibold text-white transition hover:border-[#f4a261] hover:bg-[#1b232d]"
            >
              Poprzednia
            </Link>
          ) : (
            <span className="inline-flex min-h-10 cursor-not-allowed items-center justify-center rounded-lg border border-[#26313c] bg-black/20 px-4 text-sm font-semibold text-[#6f7f8c]">
              Poprzednia
            </span>
          )}

          {pages.map((page, index) => {
            const previousPage = pages[index - 1];
            const showGap = previousPage !== undefined && page - previousPage > 1;

            return (
              <span className="flex items-center gap-2" key={page}>
                {showGap ? (
                  <span className="px-1 text-sm font-semibold text-[#6f7f8c]">
                    ...
                  </span>
                ) : null}
                <Link
                  aria-current={page === currentPage ? "page" : undefined}
                  href={buildAdminOrdersPageHref({
                    page,
                    q,
                    status: status ?? undefined,
                  })}
                  className={[
                    "inline-flex h-10 min-w-10 items-center justify-center rounded-lg border px-3 text-sm font-semibold transition",
                    page === currentPage
                      ? "border-[#f4a261] bg-[#f4a261] text-[#11151b]"
                      : "border-[#344252] bg-[#151b22] text-white hover:border-[#f4a261] hover:bg-[#1b232d]",
                  ].join(" ")}
                >
                  {page}
                </Link>
              </span>
            );
          })}

          {currentPage < totalPages ? (
            <Link
              href={buildAdminOrdersPageHref({
                page: currentPage + 1,
                q,
                status: status ?? undefined,
              })}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#344252] bg-[#151b22] px-4 text-sm font-semibold text-white transition hover:border-[#f4a261] hover:bg-[#1b232d]"
            >
              Następna
            </Link>
          ) : (
            <span className="inline-flex min-h-10 cursor-not-allowed items-center justify-center rounded-lg border border-[#26313c] bg-black/20 px-4 text-sm font-semibold text-[#6f7f8c]">
              Następna
            </span>
          )}
        </div>
      </div>
    </nav>
  );
}

function getPaginationPages(currentPage: number, totalPages: number) {
  const pages = new Set<number>([1, totalPages, currentPage]);

  for (let page = currentPage - 1; page <= currentPage + 1; page += 1) {
    if (page >= 1 && page <= totalPages) {
      pages.add(page);
    }
  }

  if (currentPage <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  }

  if (currentPage >= totalPages - 2) {
    pages.add(totalPages - 3);
    pages.add(totalPages - 2);
    pages.add(totalPages - 1);
  }

  return [...pages]
    .filter((page) => page >= 1 && page <= totalPages)
    .sort((firstPage, secondPage) => firstPage - secondPage);
}

function StatusFilterLink({
  count,
  href,
  isActive,
  label,
  status,
}: {
  count: number;
  href: string;
  isActive: boolean;
  label: string;
  status?: OrderStatus;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={[
        "inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-semibold transition",
        isActive
          ? "border-[#d7b477] bg-[#e9c991] text-[#1f1f1f]"
          : "border-[#eee7db] bg-[#fffdf8] text-[#5f5a52] hover:border-[#d7cab9] hover:text-[#1f1f1f]",
      ].join(" ")}
    >
      {status ? (
        <span
          className={[
            "h-3 w-3 rounded-full",
            getStatusDotClassName(status),
          ].join(" ")}
          aria-hidden="true"
        />
      ) : null}
      <span>{label}</span>
      <span className={isActive ? "text-[#1f1f1f]" : "text-[#8a8177]"}>
        {count}
      </span>
    </Link>
  );
}

function getStatusDotClassName(status: OrderStatus) {
  const dotClassNames: Record<OrderStatus, string> = {
    new: "bg-[#f6b84b]",
    confirmed: "bg-[#2fbf7a]",
    paid: "bg-[#3f82f6]",
    shipped: "bg-[#8c7cf0]",
    cancelled: "bg-[#df4a5b]",
  };

  return dotClassNames[status];
}

function getOrderItemProductId(slug: string) {
  return getProductBySlug(slug)?.id ?? slug;
}

function money(value: number) {
  return Math.round(Number(value) * 100) / 100;
}

function getDatePeriod(value: string, periodType: "month" | "quarter") {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;

  if (periodType === "month") {
    return `${year}-${String(month).padStart(2, "0")}`;
  }

  return `${year}-Q${Math.ceil(month / 3)}`;
}

function getWarsawDateKey(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Warsaw",
  }).format(date);
}

function getAdminDeliveryName(deliveryMethod: string) {
  return (
    deliveryOptions.find((option) => option.id === deliveryMethod)?.name ??
    deliveryMethod
  );
}

function formatOrderItemsPreview(
  items: Database["public"]["Tables"]["order_items"]["Row"][],
) {
  if (items.length === 0) {
    return "Brak produktów";
  }

  return items.map((item) => `${item.product_name} × ${item.quantity}`).join(" • ");
}

function getLatestOrderEvent(
  events: Database["public"]["Tables"]["order_events"]["Row"][],
) {
  return getSortedOrderEvents(events)[0] ?? null;
}

function getSortedOrderEvents(
  events: Database["public"]["Tables"]["order_events"]["Row"][],
) {
  return [...events].sort(
    (firstEvent, secondEvent) =>
      new Date(secondEvent.created_at).getTime() -
      new Date(firstEvent.created_at).getTime(),
  );
}

function getChronologicalOrderEvents(
  events: Database["public"]["Tables"]["order_events"]["Row"][],
) {
  return [...events].sort(
    (firstEvent, secondEvent) =>
      new Date(firstEvent.created_at).getTime() -
      new Date(secondEvent.created_at).getTime(),
  );
}

function formatOrderEvent(
  event: Database["public"]["Tables"]["order_events"]["Row"],
) {
  if (event.message) {
    return event.message;
  }

  if (event.from_status && event.to_status) {
    return `${orderStatusLabels[event.from_status]} -> ${
      orderStatusLabels[event.to_status]
    }`;
  }

  const eventLabels: Record<
    Database["public"]["Tables"]["order_events"]["Row"]["event_type"],
    string
  > = {
    status_changed: "Zmieniono status",
    payment_paid: "Płatność potwierdzona",
    payment_failed: "Płatność nieudana",
    checkout_expired: "Checkout wygasł",
    stock_restored: "Anulowano rezerwację",
    tracking_updated: "Zaktualizowano tracking",
    email_sent: "Wysłano e-mail",
    refund_created: "Zlecono zwrot",
    return_case_created: "Utworzono sprawę",
    return_case_updated: "Zaktualizowano sprawę",
    return_case_closed: "Zamknięto sprawę",
  };

  return eventLabels[event.event_type];
}

function formatEventActor(
  actorType: Database["public"]["Tables"]["order_events"]["Row"]["actor_type"],
) {
  const actorLabels: Record<typeof actorType, string> = {
    admin: "admin",
    stripe: "Stripe",
    system: "system",
  };

  return actorLabels[actorType];
}

function AdminNotice({ title, text }: { title: string; text: string }) {
  return (
    <section className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="rounded-lg border border-[#f3cbbd] bg-white p-6 shadow-sm">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fff1e8] text-[#a64022]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-semibold text-[#1f1f1f]">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-[#6d675f]">{text}</p>
      </div>
    </section>
  );
}
