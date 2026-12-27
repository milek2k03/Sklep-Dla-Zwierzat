import "server-only";
import { readRows, writeRows, transaction } from "./local-db";
export { localMode } from "./local-db";
import type { Product } from "@/types/product";
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;
function rows(table: string): Row[] {
  const list = readRows<Row>(table);
  if (table === "products")
    return (list as unknown as Product[]).map((b) => ({
      sku: b.id.toUpperCase(),
      edition: b.edition,
      name: b.name,
      slug: b.slug,
      price: b.price,
      category: b.category,
      features: b.features,
      description: b.description,
      purchase_price: b.purchasePrice ?? 0,
      compare_at_price: b.compareAtPrice ?? null,
      is_active: b.isActive ?? true,
      is_bundle: b.isBundle ?? false,
      image_url: b.imageUrl ?? null,
      image_urls: b.imageUrls ?? [],
      tag: b.tag ?? null,
      rating: b.rating,
      review_count: b.reviewCount,
    }));
  return list;
}
function save(table: string, data: Row[]) {
  const output =
    table === "products"
      ? data.map((r) => ({
          id: r.sku,
          edition: r.edition,
          slug: r.slug,
          name: r.name,
          description: r.description,
          features: r.features,
          category: r.category,
          price: r.price,
          purchasePrice: r.purchase_price,
          compareAtPrice: r.compare_at_price ?? undefined,
          tag: r.tag ?? undefined,
          rating: r.rating ?? 0,
          reviewCount: r.review_count ?? 0,
          isActive: r.is_active,
          isBundle: r.is_bundle,
          imageUrl: r.image_url ?? undefined,
          imageUrls: r.image_urls,
        }))
      : data;
  writeRows(table, output);
}
function related(table: string, row: Row): Row {
  if (table === "orders")
    return {
      ...row,
      order_items: rows("order_items").filter((i) => i.order_id === row.id),
      order_events: rows("order_events").filter((i) => i.order_id === row.id),
      return_cases: rows("return_cases").filter((i) => i.order_id === row.id),
    };
  if (table === "return_case_items")
    return {
      ...row,
      order_items: rows("order_items").find((i) => i.id === row.order_item_id),
      return_cases: rows("return_cases").find(
        (c) => c.id === row.return_case_id,
      ),
    };
  if (table === "return_cases" || table === "order_events")
    return {
      ...row,
      orders: rows("orders").find((o) => o.id === row.order_id),
      return_case_items: rows("return_case_items")
        .filter((i) => i.return_case_id === row.id)
        .map((i) => related("return_case_items", i)),
    };
  return row;
}
function match(v: unknown, pattern: string) {
  return String(v ?? "")
    .toLowerCase()
    .includes(pattern.replaceAll("%", "").toLowerCase());
}
function compare(a: unknown, b: unknown) {
  return typeof a === "number" && typeof b === "number"
    ? a - b
    : String(a).localeCompare(String(b));
}
class LocalQuery {
  private filters: Filter[] = [];
  private sorts: { key: string; asc: boolean }[] = [];
  private start = 0;
  private end: number | undefined;
  private one = false;
  private action = "read";
  private values: Row[] = [];
  private conflict = "id";
  constructor(private table: string) {}
  select() {
    return this;
  }
  eq(k: string, v: unknown) {
    this.filters.push(
      (r) =>
        k.split(".").reduce<unknown>((a, key) => (a as Row)?.[key], r) === v,
    );
    return this;
  }
  neq(k: string, v: unknown) {
    this.filters.push((r) => r[k] !== v);
    return this;
  }
  is(k: string, v: unknown) {
    return this.eq(k, v);
  }
  not(k: string, op: string, v: unknown) {
    if (op !== "is") throw Error(op);
    return this.neq(k, v);
  }
  in(k: string, v: unknown[]) {
    this.filters.push((r) => v.includes(r[k]));
    return this;
  }
  ilike(k: string, p: string) {
    this.filters.push((r) => match(r[k], p));
    return this;
  }
  or(q: string) {
    if (q.startsWith('order_number.ilike."%')) {
      const term = q.match(/^order_number\.ilike\."%((?:\\.|[^"\\])*)%"/)?.[1]
        .replace(/\\(.)/g, "$1").toLowerCase();
      this.filters.push((r) => !!term && ["order_number", "customer_email", "customer_full_name"]
        .some((key) => String(r[key] ?? "").toLowerCase().includes(term)));
      return this;
    }
    this.filters.push((r) =>
      q.split(",").some((s) => {
        if (s === "refund_total.gt.0") return Number(r.refund_total) > 0;
        if (s.endsWith(".not.is.null")) return r[s.split(".")[0]] != null;
        const [key, p] = s.split(".ilike.");
        return p && match(r[key], p);
      }),
    );
    return this;
  }
  gte(k: string, v: unknown) {
    this.filters.push((r) => compare(r[k], v) >= 0);
    return this;
  }
  lte(k: string, v: unknown) {
    this.filters.push((r) => compare(r[k], v) <= 0);
    return this;
  }
  lt(k: string, v: unknown) {
    this.filters.push((r) => compare(r[k], v) < 0);
    return this;
  }
  order(key: string, o?: { ascending?: boolean }) {
    this.sorts.push({ key, asc: o?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.end = n;
    return this;
  }
  range(start: number, end: number) {
    this.start = start;
    this.end = end + 1;
    return this;
  }
  single() {
    this.one = true;
    return this;
  }
  maybeSingle() {
    return this.single();
  }
  insert(data: Row | Row[]) {
    this.action = "insert";
    this.values = Array.isArray(data) ? data : [data];
    return this;
  }
  upsert(data: Row | Row[], opts?: { onConflict: string }) {
    this.insert(data);
    this.action = "upsert";
    this.conflict = opts?.onConflict ?? "id";
    return this;
  }
  update(data: Row) {
    this.action = "update";
    this.values = [data];
    return this;
  }
  delete() {
    this.action = "delete";
    return this;
  }
  private execute() {
    const data = rows(this.table),
      now = new Date().toISOString();
    let picked = data.filter((row) =>
      this.filters.every((f) => f(related(this.table, row))),
    );
    if (this.action === "delete")
      save(
        this.table,
        data.filter((r) => !picked.includes(r)),
      );
    else if (this.action !== "read") {
      if (this.action === "update")
        picked.forEach((r) =>
          Object.assign(r, this.values[0], { updated_at: now }),
        );
      else
        picked = this.values.map((v) => {
          const old =
            this.action === "upsert" &&
            data.find((r) => r[this.conflict] === v[this.conflict]);
          if (old) return Object.assign(old, v, { updated_at: now });
          const row = {
            id: crypto.randomUUID(),
            created_at: now,
            updated_at: now,
            ...(this.table === "return_cases"
              ? {
                  case_number:
                    "ZW-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
                  approved_refund_amount: 0,
                  approved_delivery_refund_amount: 0,
                }
              : {}),
            ...v,
          };
          data.push(row);
          return row;
        });
      const keys: Record<string, string[]> = {
        products: ["sku", "slug"],
        discount_codes: ["code"],
        product_categories: ["name"],
      };
      for (const k of keys[this.table] ?? [])
        if (new Set(data.map((r) => r[k])).size !== data.length)
          throw Error("Powtórzona wartość pola " + k);
      save(this.table, data);
    }
    for (const { key, asc } of this.sorts.reverse())
      picked.sort((a, b) => compare(a[key], b[key]) * (asc ? 1 : -1));
    const selected = picked
      .slice(this.start, this.end)
      .map((r) => related(this.table, r));
    return {
      data: this.one ? (selected[0] ?? null) : selected,
      count: picked.length,
      error: null,
    };
  }
  then(resolve: (value: unknown) => void) {
    try {
      resolve(
        this.action === "read"
          ? this.execute()
          : transaction(() => this.execute()),
      );
    } catch (e) {
      resolve({
        data: null,
        error: { message: e instanceof Error ? e.message : "Błąd zapisu" },
        count: 0,
      });
    }
  }
}
export const localAdmin = {
  from: (table: string) => new LocalQuery(table),
  rpc(name: string, args: Row) {
    if (name === "cancel_order_and_restore_stock")
      return new LocalQuery("orders")
        .update({
          status: "cancelled",
          stock_restored_at: new Date().toISOString(),
        })
        .eq("id", args.p_order_id);
    if (name === "complete_return_case") {
      const found = rows("return_cases").find(
        (c) => c.id === args.p_return_case_id,
      );
      if (!found || found.status === "closed")
        throw Error("Sprawa jest już zamknięta");
      const orders = rows("orders"),
        order = orders.find((o) => o.id === found.order_id);
      const amount = Number(args.p_refund_amount);
      const now = new Date().toISOString();
      if (order && amount > 0) {
        if (Number(order.refund_total) + amount > Number(order.total))
          throw Error("Przekroczono wartość zamówienia");
        order.refund_total = Number(order.refund_total) + amount;
        order.refund_products_total = order.refund_total;
        order.refunded_at = now;
        save("orders", orders);
      }
      return new LocalQuery("return_cases")
        .update({
          status: "closed",
          approved_refund_amount: amount,
          approved_delivery_refund_amount: 0,
          refunded_at: amount ? now : null,
          stripe_refund_id: args.p_refund_id,
        })
        .eq("id", found.id);
    }
    if (name === "revoke_marketing_preference") {
      const contacts = rows("marketing_preferences"),
        item = contacts.find((r) => r.email === args.p_email && r.is_active);
      if (item) {
        item.is_active = false;
        item.revoked_at = new Date().toISOString();
        save("marketing_preferences", contacts);
      }
      return { data: !!item, error: null };
    }
    throw Error("Funkcja wymaga połączenia z Supabase");
  },
};

export function createLocalOrder(
  order: import("@/types/order").LocalOrder,
  consent: boolean,
) {
  const now = new Date().toISOString(),
    id = crypto.randomUUID(),
    session = "cs_test_" + crypto.randomUUID().replaceAll("-", "");
  const entry = {
    id,
    order_number: order.id,
    created_at: now,
    updated_at: now,
    customer_email: order.customer.email,
    customer_full_name: order.customer.fullName,
    customer_phone: "",
    delivery_address: "",
    delivery_method: "pdf",
    delivery_cost: 0,
    subtotal: order.subtotal,
    total: order.total,
    discount_code: order.discountCode || null,
    discount_total: order.discountTotal ?? 0,
    refund_total: 0,
    refund_products_total: 0,
    refund_delivery_total: 0,
    status: "new",
    payment_method: "manual",
    stripe_checkout_session_id: session,
    paid_at: null,
    stock_restored_at: null,
    notes: "Zamówienie testowe – bez płatności",
  };
  const items = order.items.map(({ product: b }) => ({
    id: crypto.randomUUID(),
    order_id: id,
    product_name: b.name,
    product_slug: b.slug,
    created_at: now,
    quantity: 1,
    unit_price: b.price,
    line_total: b.price,
    unit_purchase_price: b.purchasePrice ?? 0,
    purchase_total: b.purchasePrice ?? 0,
  }));
  transaction(() => {
    save("order_items", [...rows("order_items"), ...items]);
    save("orders", [...rows("orders"), entry]);
    if (consent)
      save("marketing_preferences", [
        ...rows("marketing_preferences").filter(
          (c) => c.email !== entry.customer_email,
        ),
        {
          email: entry.customer_email,
          last_consented_at: now,
          is_active: true,
          revoked_at: null,
        },
      ]);
    save("order_events", [
      ...rows("order_events"),
      {
        id: crypto.randomUUID(),
        created_at: now,
        order_id: id,
        event_type: "order_created",
        message: "Złożono lokalne zamówienie testowe",
        metadata: {},
      },
    ]);
  });
  return session;
}
