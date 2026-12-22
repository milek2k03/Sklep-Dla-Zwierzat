"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomBytes, randomInt } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  cookieOptions,
  deviceCookie,
  matches,
  purchase,
  sign,
  verified,
} from "@/lib/downloads";
import { folder, localMode } from "@/lib/local-db";
import { getEmailEnv, storeContactEmail } from "@/lib/email/env";
import { getResendClient } from "@/lib/email/server";
import { getServerRequestClientIp } from "@/lib/security";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

async function allow(key: string, count: number, seconds: number) {
  if (localMode())
    return (
      await checkRateLimit(key, { limit: count, windowMs: seconds * 1000 })
    ).allowed;
  const { data, error } = await createSupabaseServiceClient()
    .rpc("check_rate_limit", {
      p_key: key,
      p_limit: count,
      p_window_seconds: seconds,
    })
    .single();
  return !error && data?.allowed === true;
}
export async function requestCode(token: string) {
  const book = await purchase(token);
  if (!book) redirect("/konto");
  const base = "/pobierz/" + token;
  if (await verified(book.owner)) redirect(base);
  if (
    !(await allow(
      "otp-ip:" + sign("ip", await getServerRequestClientIp()),
      20,
      3600,
    )) ||
    !(await allow("otp-wait:" + book.owner, 1, 60)) ||
    !(await allow("otp-send:" + book.owner, 6, 3600))
  )
    redirect(base + "?stan=limit");
  const code = randomInt(1000000).toString().padStart(6, "0");
  const nonce = randomBytes(24).toString("base64url"),
    expires = String(Date.now() + 600000);
  const proof = sign("otp", book.owner, nonce, expires, code);
  try {
    if (localMode())
      await writeFile(path.join(folder, "kod-pdf.txt"), code, { mode: 0o600 });
    else {
      const { storeFromEmail } = getEmailEnv();
      if (!storeFromEmail) throw Error();
      const result = await getResendClient().emails.send({
        from: storeFromEmail,
        to: book.email,
        replyTo: storeContactEmail,
        subject: "Kod dostępu do e-booka • Szczypta Ciepła",
        text:
          "Twój kod do pobrania e-booka: " +
          code +
          "\n\nWpisz go w przeglądarce, w której prosisz o dostęp. Kod jest ważny 10 minut. Nie przekazuj go nikomu. Jeśli to nie Ty prosisz o kod, zignoruj tę wiadomość.",
      });
      if (result.error || !result.data?.id) throw Error();
    }
  } catch {
    redirect(base + "?stan=blad");
  }
  (await cookies()).set("sc_code", [nonce, expires, proof].join("."), {
    ...cookieOptions,
    maxAge: 600,
  });
  redirect(base + "?stan=kod");
}
export async function confirmCode(token: string, form: FormData) {
  const book = await purchase(token);
  if (!book) redirect("/konto");
  const base = "/pobierz/" + token;
  const jar = await cookies();
  const [nonce, expires, proof] = (jar.get("sc_code")?.value || "").split(".");
  const code = String(form.get("code") || "").trim();
  if (!proof || !(Number(expires) > Date.now()))
    redirect(base + "?stan=wygasl");
  if (!(await allow("otp-try:" + sign("attempt", nonce), 5, 610)))
    redirect(base + "?stan=proby");
  if (
    !/^\d{6}$/.test(code) ||
    !matches(proof, sign("otp", book.owner, nonce, expires, code))
  )
    redirect(base + "?stan=zly");
  if (!(await allow("otp-used:" + nonce, 1, 610)))
    redirect(base + "?stan=wygasl");
  const remember = form.has("remember"),
    seconds = remember ? 2592000 : 3600;
  const until = String(Date.now() + seconds * 1000);
  jar.set("sc_code", "", { ...cookieOptions, maxAge: 0 });
  jar.set(deviceCookie, until + "." + sign("reader", book.owner, until), {
    ...cookieOptions,
    ...(remember ? { maxAge: seconds } : {}),
  });
  redirect(base);
}
export async function forget(token: string) {
  (await cookies()).set(deviceCookie, "", { ...cookieOptions, maxAge: 0 });
  if (!(await purchase(token))) redirect("/konto");
  redirect("/pobierz/" + token);
}
