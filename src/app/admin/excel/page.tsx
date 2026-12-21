import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/supabase/admin";
import Link from "next/link";
export const dynamic = "force-dynamic";
const reports = [
  ["sales-ledger", "Sprzedaż", "Zamówienia i przychód narastająco"],
  ["expenses", "Koszty", "Wydatki, dokumenty i metody płatności"],
  [
    "financial-report",
    "Wynik finansowy",
    "Szczegółowe przychody, zwroty i koszty",
  ],
  ["financial-report/pit", "Ewidencja do PIT", "Działalność nierejestrowana"],
];
export default async function Excel() {
  if ((await getAdminSession()).status !== "admin") redirect("/admin/login");
  return (
    <section className="mx-auto max-w-6xl px-5 py-10">
      <p className="text-sm uppercase tracking-wide text-[#f4a261]">
        Raporty i arkusze
      </p>
      <h1 className="my-3 text-4xl font-semibold">Excel</h1>
      <p className="mb-7 text-slate-300">
        Pozostaw daty puste, aby pobrać cały okres.
      </p>
      <div className="grid gap-5 lg:grid-cols-2">
        {reports.map(([path, label, description]) => (
          <form
            key={path}
            action={"/api/admin/" + path + "/export"}
            method="get"
            className="rounded-xl border border-white/15 bg-[#191e26] p-5"
          >
            <h2 className="text-2xl font-semibold">{label}</h2>
            <p className="mt-1 text-sm text-slate-300">{description}</p>
            <div className="my-5 flex flex-wrap gap-3">
              {["from", "to"].map((key, i) => (
                <label className="text-sm" key={key}>
                  {i ? "Do" : "Od"}
                  <input
                    name={key}
                    type="date"
                    className="mt-1 block rounded-md border border-white/20 bg-[#10141b] p-2 text-white [color-scheme:dark]"
                  />
                </label>
              ))}
            </div>
            <button
              name="format"
              value="xlsx"
              className="cursor-pointer rounded-md bg-[#f4a261] px-4 py-3 font-semibold text-black"
            >
              Pobierz Excel
            </button>
            <button
              name="format"
              value="csv"
              className="ml-4 cursor-pointer underline"
            >
              CSV
            </button>
          </form>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-5">
        <a
          href="/api/admin/products/export"
          className="rounded-md border border-white/25 px-4 py-3"
        >
          Pobierz katalog XLSX
        </a>
        <Link className="underline" href="/admin/products#import">
          Importuj produkty z Excela lub CSV
        </Link>
      </div>
    </section>
  );
}
