"use server";
import { z } from "zod";
import { headers } from "next/headers";
import { randomInt, createHmac } from "node:crypto";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { getResendClient } from "@/lib/email/server";
import { storeContactEmail } from "@/lib/email/env";
export async function subscribe(
  previous: { message: string; ticket: string; email: string; done: boolean },
  form: FormData,
) {
  const empty = {
    ticket: "",
    email: "",
    done: false,
    message: "Zapis jest chwilowo niedostępny.",
  };
  const secret = process.env.MARKETING_UNSUBSCRIBE_SECRET,
    from = process.env.STORE_FROM_EMAIL;
  if (
    (process.env.MARKETING_ENABLED !== "true" &&
      process.env.NEWSLETTER_ENABLED !== "true") ||
    !secret ||
    secret.length < 32 ||
    !from ||
    !process.env.RESEND_API_KEY
  )
    return empty;
  const address = z
    .string()
    .trim()
    .email()
    .max(254)
    .safeParse(previous.ticket ? previous.email : form.get("email"));
  if (!address.success) return { ...empty, message: "Sprawdź adres e-mail." };
  const email = address.data.toLowerCase();
  const hash = (value: string) =>
    createHmac("sha256", secret)
      .update("newsletter-v1:" + value)
      .digest("hex");
  const allow = async (key: string, limit: number) =>
    (await checkRateLimit("news:" + hash(key), { limit, windowMs: 900000 }))
      .allowed;
  try {
    if (!previous.ticket) {
      if (!form.has("accept"))
        return { ...empty, message: "Zaznacz zgodę na newsletter." };
      const ip =
        (await headers()).get("x-forwarded-for")?.split(",")[0] || "local";
      if (!(await allow("ip:" + ip, 8)) || !(await allow(email, 2)))
        return { ...empty, message: "Spróbuj za 15 minut." };
      const code = String(randomInt(100000, 1000000)),
        time = Date.now();
      const { error } = await getResendClient().emails.send({
        from,
        to: email,
        replyTo: storeContactEmail,
        subject: "Potwierdź zapis do newslettera Szczypty Ciepła",
        text:
          "Twój kod to " +
          code +
          ". Wpisz go w ciągu 10 minut na stronie sklepu. Jeśli to nie Ty, zignoruj wiadomość.",
      });
      if (error) return empty;
      return {
        email,
        ticket: time + "." + hash([email, time, code].join(":")),
        message: "Sprawdź pocztę i wpisz kod w ciągu 10 minut.",
        done: false,
      };
    }
    const [time, signature] = previous.ticket.split(".");
    if (!Number.isFinite(Number(time)) || Date.now() - Number(time) > 600000)
      return { ...empty, message: "Kod wygasł. Zapisz się ponownie." };
    if (!(await allow("verify:" + email, 5)))
      return { ...empty, message: "Zbyt wiele prób. Spróbuj za 15 minut." };
    if (signature !== hash([email, time, form.get("code")].join(":")))
      return {
        ticket: previous.ticket,
        email,
        message: "Niepoprawny kod.",
        done: false,
      };
    if (!(await allow("used:" + signature, 1)))
      return { ...empty, message: "Kod już wykorzystany." };
    const db = createSupabaseServiceClient();
    const { data, error: readError } = await db
      .from("marketing_preferences")
      .select("updated_at")
      .eq("email", email)
      .maybeSingle();
    if (readError || (data && Date.parse(data.updated_at) > Number(time)))
      return empty;
    const now = new Date().toISOString();
    const { error } = await db.from("marketing_preferences").upsert({
      email,
      is_active: true,
      last_consented_at: now,
      updated_at: now,
      revoked_at: null,
    });
    if (error) return empty;
    return {
      ...empty,
      done: true,
      message: "Zapis potwierdzony! Oto Twój przepis.",
    };
  } catch {
    return empty;
  }
}
