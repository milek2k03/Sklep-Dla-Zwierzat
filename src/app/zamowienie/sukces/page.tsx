import { localMode } from "@/lib/local-admin";
import Link from "next/link";
import { hasSupabaseServiceEnv } from "@/lib/supabase/env";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { downloadLinks } from "@/lib/downloads";
import { ClearPaidCart } from "@/components/ClearPaidCart";
export const metadata = {
  title: "Potwierdzenie zamówienia",
  robots: { index: false },
};
export default async function Success({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: id } = await searchParams;
  const order =
    id &&
    /^cs_(test|live)_[A-Za-z0-9]+$/.test(id) &&
    (hasSupabaseServiceEnv() || localMode())
      ? (
          await createSupabaseServiceClient()
            .from("orders")
            .select("*, order_items (*)")
            .eq("stripe_checkout_session_id", id)
            .maybeSingle()
        ).data
      : null;
  const links = order ? await downloadLinks(order) : [];
  return (
    <section className="wrap paper narrow">
      {order && localMode() && !links.length ? (
        <>
          <ClearPaidCart />
          <h1>Zamówienie testowe</h1>
          <p>{order.order_number}</p>
          <p>
            Płatność i e-mail są wyłączone. Aby sprawdzić pobieranie PDF, ustaw
            status „Opłacone” w <Link href="/admin">panelu zamówień</Link>.
          </p>
        </>
      ) : links.length ? (
        <>
          <ClearPaidCart />
          <h1>Dziękujemy za zakup!</h1>
          <p>
            Zamówienie {order?.order_number} · Sprawdź pocztę. Każdy e-book
            wysyłamy w osobnej wiadomości. Załącznik PDF otworzysz bez kodu.
            Jeśli plik jest za duży, otrzymasz link. Pobieranie przez stronę
            wymaga potwierdzenia kodem e-mail.
          </p>
          {links.map((l) => (
            <p key={l.url}>
              <a href={l.url}>Pobierz {l.name} (PDF)</a>
            </p>
          ))}
        </>
      ) : (
        <>
          <h1>Potwierdzenie zamówienia</h1>
          <p>
            Po potwierdzeniu płatności każdy e-book wyślemy w osobnym mailu z
            załącznikiem PDF lub linkiem, jeśli plik jest za duży.
          </p>
        </>
      )}
      <Link className="cta" href="/konto">
        Moje e-booki
      </Link>
    </section>
  );
}
