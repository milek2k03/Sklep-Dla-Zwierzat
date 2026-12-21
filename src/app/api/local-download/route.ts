import { localMode } from "@/lib/local-admin";
import { digest } from "@/lib/local-auth";
import { database, privateFolder } from "@/lib/local-db";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { localHost } from "@/lib/local-books";
import { readFile } from "node:fs/promises";
import path from "node:path";
export async function GET(req: Request) {
  const reject = () => new Response(null, { status: 404 });

  if (!localMode() || !localHost(req.headers.get("host"))) return reject();
  const token = new URL(req.url).searchParams.get("token");
  if (!token || !/^[-_A-Za-z0-9]{43}$/.test(token)) return reject();
  const grant = database()
    .prepare(
      "select order_id,item_id from downloads where digest=? and expires>?",
    )
    .get(digest(token), Date.now());
  if (!grant) return reject();
  const { data: order } = await createSupabaseServiceClient()
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", String(grant.order_id))
    .eq("delivery_method", "pdf")
    .eq("payment_method", "manual")
    .eq("status", "paid")
    .maybeSingle();
  const slug = order?.order_items.find(
    (item) => item.id === grant.item_id,
  )?.product_slug;
  if (
    !slug ||
    !order?.paid_at ||
    order.refunded_at ||
    order.refund_total ||
    !/^[a-z0-9-]+$/.test(slug)
  )
    return reject();
  const data = await readFile(path.join(privateFolder, slug + ".pdf")).catch(
    () => null,
  );
  return data
    ? new Response(new Uint8Array(data), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="' + slug + '.pdf"',
          "Cache-Control": "private, no-store",
        },
      })
    : reject();
}
