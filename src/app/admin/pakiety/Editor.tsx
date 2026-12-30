"use client";
import { startTransition, useActionState, useState } from "react";
import type { Plan } from "@/lib/offer-plan";
import { formatPrice } from "@/lib/format";
type Book = { slug: string; name: string; price: number; active: boolean };
function Dates({ id, from, to }: { id: string; from?: string; to?: string }) {
  return (
    <div className="flex flex-wrap gap-4">
      <label>
        Od
        <input
          className="block"
          name={id + "-from"}
          type="date"
          defaultValue={from}
        />
      </label>
      <label>
        Do włącznie
        <input
          className="block"
          name={id + "-to"}
          type="date"
          defaultValue={to}
        />
      </label>
    </div>
  );
}
export function Editor({
  books,
  plan,
  save,
}: {
  books: Book[];
  plan: Plan;
  save: (previous: string, form: FormData) => Promise<string>;
}) {
  const [sets, set] = useState(
    plan.bundles.map((b, i) => ({ ...b, id: "bundle_" + i })),
  );
  const [message, action, pending] = useActionState(save, "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="mx-auto max-w-4xl grid gap-5 p-5"
    >
      <h1 className="text-3xl font-semibold">Pakiety i premiery</h1>
      <fieldset className="grid gap-3 rounded-xl border p-5 min-w-0">
        <label className="flex items-center gap-3 font-semibold">
          <input
            type="checkbox"
            name="rankedPrices"
            defaultChecked={!!plan.rankedPrices}
          />
          Ceny od 1 zł
        </label>
        <p>
          Po zapisaniu wszyscy klienci zobaczą nowe ceny. Najtańszy dostępny
          e-book kosztuje 1 zł, kolejny 2 zł, następny 3 zł i tak dalej.
          Kolejność zależy od cen katalogowych.
        </p>
        <p>
          Minimalna płatność Stripe to 2 zł. Pakiety i kody rabatowe będą
          wyłączone. Aby przywrócić ceny katalogowe, odznacz opcję i zapisz
          zmiany.
        </p>
      </fieldset>
      <p>
        Daty obowiązują według czasu polskiego. Puste pole oznacza brak
        ograniczenia. Pakiet pojawi się, gdy wszystkie wybrane tomy będą w
        sprzedaży.
      </p>
      {sets.map((b) => (
        <fieldset
          key={b.id}
          className="grid gap-4 rounded-xl border p-5 min-w-0"
        >
          <input type="hidden" name="key" value={b.id} />
          <label>
            Nazwa pakietu
            <input
              className="block w-full"
              required
              name={b.id + "-title"}
              maxLength={90}
              defaultValue={b.title}
            />
          </label>
          {books.map((book) => (
            <label key={book.slug}>
              <input
                type="checkbox"
                name={b.id + "-slug"}
                value={book.slug}
                checked={b.slugs.includes(book.slug)}
                onChange={(e) =>
                  set(
                    sets.map((s) =>
                      s.id !== b.id
                        ? s
                        : {
                            ...s,
                            slugs: e.target.checked
                              ? [...s.slugs, book.slug]
                              : s.slugs.filter((v) => v !== book.slug),
                          },
                    ),
                  )
                }
              />{" "}
              {book.name} · {formatPrice(book.price)}
              {!book.active && " (nieaktywny)"}
            </label>
          ))}
          <label>
            Cena pakietu w zł
            <input
              className="block"
              name={b.id + "-price"}
              type="number"
              step=".01"
              min=".01"
              required
              defaultValue={b.price ? b.price / 100 : ""}
            />
          </label>
          <span>
            Suma cen osobno{" "}
            {formatPrice(
              books.reduce(
                (n, item) => n + (b.slugs.includes(item.slug) ? item.price : 0),
                0,
              ),
            )}
          </span>
          <Dates id={b.id} from={b.from} to={b.to} />
          <button
            className="justify-self-start underline"
            type="button"
            onClick={() => set(sets.filter((s) => s.id !== b.id))}
          >
            Usuń pakiet
          </button>
        </fieldset>
      ))}
      <button
        type="button"
        className="rounded-lg border p-3"
        onClick={() =>
          set([
            ...sets,
            {
              title: "",
              price: 0,
              slugs: [],
              from: "",
              to: "",
              id: "bundle_" + crypto.randomUUID(),
            },
          ])
        }
      >
        Dodaj pakiet
      </button>
      <h2 className="text-2xl">Terminy sprzedaży e-booków</h2>
      <p>
        Włącz produkt w zakładce Produkty i ustaw tutaj okres widoczności. Po
        zakończeniu sprzedaży klienci nadal mają dostęp do swoich zakupów.
      </p>
      {books.map((b) => (
        <fieldset className="rounded-xl border p-4 min-w-0" key={b.slug}>
          <legend>{b.name}</legend>
          <Dates
            id={b.slug}
            {...plan.releases.find((r) => r.slug === b.slug)}
          />
        </fieldset>
      ))}
      <p role="status">{message}</p>
      <button
        disabled={pending || !books.length}
        className="rounded-lg bg-orange-300 text-black font-bold p-4"
      >
        {pending ? "Zapisywanie…" : "Zapisz zmiany"}
      </button>
    </form>
  );
}
