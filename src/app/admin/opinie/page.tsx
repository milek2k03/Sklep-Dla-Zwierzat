import { getAdminSession } from "@/lib/supabase/admin";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { localMode } from "@/lib/local-admin";
import { redirect } from "next/navigation";
import { moderate } from "@/app/reviews";
const labels = {
  pending: "Do sprawdzenia",
  published: "Zatwierdzone",
  hidden: "Ukryte",
};
export default async function Page() {
  if ((await getAdminSession()).status !== "admin") redirect("/admin/login");
  if (localMode()) return <p>Opinie wymagają połączenia z bazą sklepu.</p>;
  const { data, error } = await createSupabaseServiceClient()
    .from("book_reviews")
    .select("*,order_items(product_name)")
    .order("created_at", { ascending: false });
  return (
    <section className="grid gap-5 p-4">
      <h1>Opinie czytelników</h1>
      <p>
        Sprawdź, czy treść dotyczy e-booka i nie zawiera danych osobowych, spamu
        ani obraźliwych sformułowań. Stosuj te same zasady dla każdej oceny.
      </p>
      {error ? (
        <p>Nie udało się pobrać opinii.</p>
      ) : (
        Object.entries(labels).map(([state, title]) => {
          const rows = data.filter((r) => r.state === state);
          return (
            <section key={state}>
              <h2>
                {title} ({rows.length})
              </h2>
              {rows.map((r) => (
                <article
                  key={r.item_id}
                  className="mt-4 rounded-lg border border-white/15 p-5"
                >
                  <strong>
                    {r.order_items?.product_name} · {r.stars}/5 ·{" "}
                    {r.created_at.slice(0, 10)}
                  </strong>
                  <blockquote className="my-4 wrap-anywhere">
                    {r.body}
                  </blockquote>
                  <form action={moderate} className="flex flex-wrap gap-2">
                    <input type="hidden" name="id" value={r.item_id} />
                    {Object.entries({
                      published: "Zatwierdź",
                      hidden: "Ukryj",
                      pending: "Do sprawdzenia",
                    })
                      .filter(([s]) => s !== state)
                      .map(([s, label]) => (
                        <button
                          name="state"
                          key={s}
                          value={s}
                          className="rounded border px-4 py-2"
                        >
                          {label}
                        </button>
                      ))}
                  </form>
                </article>
              ))}
            </section>
          );
        })
      )}
    </section>
  );
}
