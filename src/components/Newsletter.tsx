"use client";
import { useActionState } from "react";
import { subscribe } from "@/app/newsletter";
export function Newsletter() {
  const [state, action, busy] = useActionState(subscribe, {
    message: "",
    ticket: "",
    email: "",
    done: false,
  });
  return (
    <section className="wrap paper">
      <h2>Przepis na dobry początek</h2>
      <p role="status">{state.message}</p>
      {state.done ? (
        <article>
          <h3>Owsianka z jabłkiem i cynamonem</h3>
          <p>
            Na dwie porcje podpraż na suchej patelni 80 g płatków owsianych.
            Wlej 400 ml mleka i gotuj 5 minut na małym ogniu, mieszając. Pokrój
            jabłko w kostkę, dodaj pół łyżeczki cynamonu i dwie łyżki wody. Duś
            osobno przez 4 minuty. Rozłóż owsiankę do miseczek i dodaj ciepłe
            jabłko.
          </p>
        </article>
      ) : (
        <form className="grid max-w-xl gap-4" action={action}>
          {state.ticket ? (
            <input
              key="code"
              required
              pattern="[0-9]{6}"
              inputMode="numeric"
              name="code"
              aria-label="Kod potwierdzający"
              placeholder="Kod z wiadomości"
            />
          ) : (
            <>
              <p>
                Zapisz się do newslettera i odbierz przepis na owsiankę z
                jabłkiem.
              </p>
              <input
                key="email"
                required
                type="email"
                name="email"
                aria-label="Adres e-mail"
                placeholder="Twój e-mail"
              />
              <label>
                <input required name="accept" type="checkbox" /> Chcę otrzymywać
                e-mailem przepisy, nowości i promocje Szczypty Ciepła. Mogę
                wycofać zgodę w każdej chwili.{" "}
                <a href="/polityka-prywatnosci">Prywatność</a>
              </label>
            </>
          )}
          <button disabled={busy} className="cta">
            {busy
              ? "Chwileczkę…"
              : state.ticket
                ? "Potwierdzam zapis"
                : "Wyślij kod"}
          </button>
        </form>
      )}
    </section>
  );
}
