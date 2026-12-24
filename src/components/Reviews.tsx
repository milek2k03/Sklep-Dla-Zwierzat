import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { hasSupabaseServiceEnv } from "@/lib/supabase/env";
export async function Reviews({ slug }: { slug?: string }) {
  if (!hasSupabaseServiceEnv()) return null;
  const query = createSupabaseServiceClient()
    .from("visible_reviews")
    .select("*")
    .order("created_at", { ascending: false });
  const { data } = await (slug ? query.eq("product_slug", slug) : query).limit(
    slug ? 12 : 3,
  );
  if (!data?.length) return null;
  return (
    <section className={slug ? "paper" : "wrap paper"}>
      <h2>Opinie czytelników</h2>
      <p>Opinie po zakupie i potwierdzeniu adresu e-mail.</p>
      <div className="grid gap-4 md:grid-cols-3">
        {data.map((r, i) => (
          <figure
            key={i}
            className="rounded-2xl border border-[#dcc6af] bg-[#fcf6ef] p-6"
          >
            <figcaption>
              {r.product_name} · {r.stars}/5
            </figcaption>
            <blockquote className="mt-4 whitespace-pre-line">
              {r.body}
            </blockquote>
          </figure>
        ))}
      </div>
    </section>
  );
}
