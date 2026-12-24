import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { localMode, folder, privateFolder } from "./local-db";
import { readFile } from "node:fs/promises";
import { watermark } from "./watermark";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { Database } from "@/types/supabase";
type Tables = Database["public"]["Tables"];
type Purchase = Tables["orders"]["Row"] & {
  order_items: Tables["order_items"]["Row"][];
};

function secret() {
  if (localMode()) {
    mkdirSync(folder, { recursive: true });
    const file = path.join(folder, "download-secret");
    if (!existsSync(file))
      writeFileSync(file, randomBytes(32), { flag: "wx", mode: 0o600 });
    return readFileSync(file);
  }
  const value = process.env.EBOOK_ACCESS_SECRET;
  if (!value || value.length < 32) throw Error("Missing EBOOK_ACCESS_SECRET");
  return value;
}
export function sign(...parts: string[]) {
  return createHmac("sha256", secret())
    .update(JSON.stringify(parts))
    .digest("base64url");
}
export function matches(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function paid(order: Purchase) {
  return (
    order.delivery_method === "pdf" &&
    order.status === "paid" &&
    order.paid_at &&
    (localMode()
      ? order.payment_method === "manual"
      : !!order.stripe_payment_intent_id) &&
    !order.refunded_at &&
    !order.refund_total
  );
}
function ticket(order: Purchase, itemId: string) {
  return [
    order.id,
    itemId,
    sign("link", order.id, itemId, order.customer_email),
  ].join(".");
}
export async function downloadLinks(order: Purchase) {
  if (!paid(order)) return [];
  const base = localMode()
    ? ""
    : (
        process.env.NEXT_PUBLIC_APP_URL || "https://www.szczyptaciepla.pl"
      ).replace(/\/$/, "");
  return order.order_items.map((i) => ({
    name: i.product_name,
    url: base + "/pobierz/" + ticket(order, i.id),
  }));
}

export async function personalizedPdf(
  slug: string,
  email: string,
  limit = Infinity,
) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw Error("Invalid edition");
  const file = slug + ".pdf";
  const source = localMode()
    ? new Blob([new Uint8Array(await readFile(path.join(privateFolder, file)))])
    : (
        await createSupabaseServiceClient()
          .storage.from("ebooks")
          .download(file)
      ).data;
  if (!source) throw Error("Missing file");
  if (source.size > limit) return null;
  const bytes = await watermark(
    new Uint8Array(await source.arrayBuffer()),
    email,
  );
  return bytes.byteLength <= limit ? bytes : null;
}

export async function pdfAttachments(order: Purchase) {
  if (!paid(order) || order.customer_email_sent_at) return [];
  // Leave room for Base64 and MIME. Never deliver a partial set of books.
  let remaining = 17_000_000;
  const files = [];
  for (const item of order.order_items) {
    const pdf = await personalizedPdf(
      item.product_slug,
      order.customer_email,
      remaining,
    );
    if (!pdf) return [];
    remaining -= pdf.byteLength;
    files.push({
      filename: item.product_slug + ".pdf",
      content: Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength).toString(
        "base64",
      ),
      contentType: "application/pdf",
    });
  }
  return files;
}
export async function purchase(token: string) {
  if (
    typeof token !== "string" ||
    !/^([0-9a-f-]{36}\.){2}[\w-]{43}$/.test(token)
  )
    return null;
  const [id, itemId] = token.split(".");
  const { data: order, error } = await createSupabaseServiceClient()
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", id)
    .maybeSingle();
  if (error || !order || !paid(order) || !matches(token, ticket(order, itemId)))
    return null;
  const item = order.order_items.find((i) => i.id === itemId);
  if (!item || !/^[a-z0-9-]+$/.test(item.product_slug)) return null;
  return {
    email: order.customer_email,
    itemId:item.id,slug: item.product_slug,
    name: item.product_name,
    owner: sign("owner", order.customer_email),
  };
}
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/pobierz",
};
export const deviceCookie = "sc_reader";
export async function verified(owner: string) {
  const value = (await cookies()).get(deviceCookie)?.value || "";
  const [expires] = value.split(".");
  return (
    Number(expires) > Date.now() &&
    matches(value, expires + "." + sign("reader", owner, expires))
  );
}
