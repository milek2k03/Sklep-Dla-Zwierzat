"use server";
import { getAdminSession } from "@/lib/supabase/admin";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { sendPaidOrderEmails } from "@/lib/email/order-emails";
import { checkRateLimit } from "@/lib/rate-limit";
import { revalidatePath } from "next/cache";
import { localMode } from "@/lib/local-admin";
export async function resendBook(id: string) {
  if (localMode() || (await getAdminSession()).status !== "admin")
    return "Brak dostępu";
  const db = createSupabaseServiceClient();
  const { data: order, error } = await db
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", id)
    .single();
  if (
    error ||
    !order ||
    order.status !== "paid" ||
    order.delivery_method !== "pdf" ||
    !order.paid_at ||
    !order.stripe_payment_intent_id ||
    order.refunded_at ||
    order.refund_total ||
    order.stripe_refund_id
  )
    return "Zamówienie nie kwalifikuje się do wysyłki";
  if (
    !(await checkRateLimit("resend:" + id, { limit: 1, windowMs: 60000 }))
      .allowed
  )
    return "Odczekaj minutę przed kolejną próbą";
  const now = new Date().toISOString();
  const result = await sendPaidOrderEmails(
    {
      ...order,
      customer_email_sent_at: null,
      admin_email_sent_at: now,
    },
    order.customer_email_sent_at
      ? "repeat-" + Date.parse(order.customer_email_sent_at)
      : "purchase",
  );
  if (!result.customerEmailSent) return "Wysyłka nie powiodła się";
  const saved = await db
    .from("orders")
    .update({ customer_email_sent_at: now })
    .eq("id", id);
  const logged = await db.from("order_events").insert({
    order_id: id,
    event_type: "email_sent",
    actor_type: "admin",
    message: "Ponowna wysyłka e-booka.",
    metadata: { customer_email_sent_at: now },
  });
  revalidatePath("/admin");
  if (logged.error) return "Wysłano, zapis historii nie powiódł się";
  return saved.error
    ? "Wysłano, zapis daty nie powiódł się"
    : "Przekazano wiadomość do wysyłki";
}
