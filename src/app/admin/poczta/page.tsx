import { getAdminSession } from "@/lib/supabase/admin";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { localMode } from "@/lib/local-admin";
import { redirect } from "next/navigation";
import Link from "next/link";
export default async function Page() {
  if ((await getAdminSession()).status !== "admin") redirect("/admin/login");
  if (localMode()) return <p>Wysyłka wyłączona w trybie lokalnym.</p>;
  const { data, error } = await createSupabaseServiceClient()
    .from("order_events")
    .select("id,created_at,message,metadata,orders(order_number)")
    .eq("event_type", "email_sent")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <section className="grid gap-4 p-4">
      <h1>Historia wiadomości</h1>
      <p>
        Ostatnie 100 zgłoszeń wysyłki do operatora poczty. Potwierdzenie odbioru
        sprawdzisz w Resend.
      </p>
      {error
        ? "Nie udało się pobrać historii."
        : !data.length
          ? "Brak wysyłek."
          : data.map((r) => {
              const meta =
                r.metadata && typeof r.metadata === "object" ? r.metadata : {};
              const n = r.orders?.order_number;
              return (
                <article
                  key={r.id}
                  className="flex flex-wrap justify-between gap-3 rounded-lg border border-white/15 p-4"
                >
                  <Link
                    className="underline"
                    href={"/admin?status=all&q=" + encodeURIComponent(n ?? "")}
                  >
                    {n}
                  </Link>
                  <span>
                    {r.message}{" "}
                    {"customer_email_sent_at" in meta ? " Klient" : ""}{" "}
                    {"admin_email_sent_at" in meta ? " Sklep" : ""}
                  </span>
                  <time>
                    {new Date(r.created_at).toLocaleString("pl-PL", {
                      timeZone: "Europe/Warsaw",
                    })}
                  </time>
                </article>
              );
            })}
    </section>
  );
}
