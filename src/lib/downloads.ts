import { database, transaction } from "./local-db";
import { digest } from "./local-auth";
import { randomBytes } from "node:crypto";
import { localMode } from "@/lib/local-admin";
import "server-only";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import type { Database } from "@/types/supabase";
type Tables = Database["public"]["Tables"];
type Purchase = Tables["orders"]["Row"] & {
  order_items: Tables["order_items"]["Row"][];
};
export async function downloadLinks(order: Purchase) {
  if (
    order.delivery_method !== "pdf" ||
    order.status !== "paid" ||
    !order.paid_at ||
    (!order.stripe_payment_intent_id && !localMode()) ||
    order.refunded_at ||
    order.refund_total > 0
  )
    return [];
  if (localMode() && order.payment_method === "manual") {
    return transaction(() => {
      const db = database();
      db.prepare("delete from downloads where expires<=?").run(Date.now());
      const issue = db.prepare("insert into downloads values(?,?,?,?)");
      return order.order_items.map((item) => {
        const token = randomBytes(32).toString("base64url");
        issue.run(digest(token), order.id, item.id, Date.now() + 3600000);
        return {
          name: item.product_name,
          url: "/api/local-download?token=" + token,
        };
      });
    });
  }
  const storage = createSupabaseServiceClient().storage.from("ebooks");
  return Promise.all(
    order.order_items.map(async (item) => {
      if (!/^[a-z0-9-]+$/.test(item.product_slug))
        throw Error("Invalid edition");
      const file = item.product_slug + ".pdf";
      const { data, error } = await storage.createSignedUrl(file, 3600, {
        download: file,
      });
      if (error) throw error;
      return { name: item.product_name, url: data.signedUrl };
    }),
  );
}
