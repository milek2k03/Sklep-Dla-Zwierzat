import "server-only";
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { products } from "./book-seed";
import { productCategories } from "./product-categories";

export const folder = path.join(
  process.cwd(),
  ".books",
  localMode() && process.env.SC_SERIES_PREVIEW === "1" ? "series" : "",
);
export const privateFolder = path.join(folder, "private");
export function localMode() {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !process.env.SUPABASE_SERVICE_ROLE_KEY &&
    !process.env.SUPABASE_SECRET_KEY &&
    !process.env.STRIPE_SECRET_KEY &&
    !process.env.RESEND_API_KEY
  );
}
const tables = [
  "products",
  "product_categories",
  "expense_entries",
  "discount_codes",
  "marketing_preferences",
  "orders",
  "order_events",
  "order_items",
  "return_cases",
  "return_case_items",
  "conversion_events",
];
let connection: DatabaseSync | undefined;
export function database() {
  if (!localMode()) throw Error("Local storage disabled");
  if (connection) return connection;
  mkdirSync(privateFolder, { recursive: true });
  const db = new DatabaseSync(path.join(folder, "szczypta.sqlite"));
  db.exec(
    "pragma busy_timeout=5000; pragma journal_mode=WAL; pragma foreign_keys=ON; BEGIN IMMEDIATE",
  );
  try {
    db.exec(
      "create table if not exists settings (key text primary key, value text not null); create table if not exists admin (id integer primary key check(id=1), email text not null, salt text not null, verifier text not null); create table if not exists sessions (digest text primary key, expires integer not null); create table if not exists downloads(digest text primary key, order_id text not null,item_id text not null, expires integer not null)",
    );
    const first = !db
      .prepare("select 1 from settings where key='initialized'")
      .get();
    for (const table of tables) {
      db.exec(
        "create table if not exists " +
          table +
          " (position integer primary key, data text not null check(json_valid(data)))",
      );
      if (!first) continue;
      const old = path.join(
        folder,
        table === "products" ? "catalog.json" : table + ".json",
      );
      const initial = existsSync(old)
        ? JSON.parse(readFileSync(old, "utf8"))
        : table === "products"
          ? products
          : table === "product_categories"
            ? productCategories.slice(1).map((name) => ({ name }))
            : [];
      if (!Array.isArray(initial)) throw Error("Niepoprawny plik " + old);
      const stmt = db.prepare("insert into " + table + " (data) values (?)");
      for (const row of initial) stmt.run(JSON.stringify(row));
    }
    if (first) {
      const contact = path.join(folder, "contact.txt");
      if (existsSync(contact))
        db.prepare("insert into settings values('contact',?)").run(
          readFileSync(contact, "utf8"),
        );
      db.exec("insert into settings values('initialized','1')");
    }
    db.exec("COMMIT");
    connection = db;
    return db;
  } catch (error) {
    db.exec("ROLLBACK");
    db.close();
    throw error;
  }
}
export function transaction<T>(work: () => T): T {
  const db = database();
  if (db.isTransaction) return work();
  db.exec("begin immediate");
  try {
    const result = work();
    db.exec("commit");
    return result;
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}
export function readRows<T>(name: string): T[] {
  if (!tables.includes(name)) throw Error("Invalid table");
  return database()
    .prepare("select data from " + name + " order by position")
    .all()
    .map((row) => JSON.parse(String(row.data)));
}
export function writeRows(name: string, rows: unknown[]) {
  if (!tables.includes(name)) throw Error("Invalid table");
  transaction(() => {
    const db = database();
    const upsert = db.prepare(
      "insert into " +
        name +
        "(position,data) values (?,?) on conflict(position) do update set data=excluded.data where data<>excluded.data",
    );
    rows.forEach((v, i) => upsert.run(i + 1, JSON.stringify(v)));
    db.prepare("delete from " + name + " where position>?").run(rows.length);
  });
}
