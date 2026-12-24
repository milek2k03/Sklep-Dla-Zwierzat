import { purchase, verified } from "@/lib/downloads";
import { cookies } from "next/headers";
import { confirmCode, forget, requestCode } from "./actions";
import { review } from "@/app/reviews";
import Link from "next/link";
export const metadata = {
  title: "Pobierz e-book",
  robots: { index: false, follow: false },
  referrer: "same-origin" as const,
};
const messages: Record<string, string> = {
  opinia: "Dziękujemy! Opinia czeka na sprawdzenie.",
  istnieje: "Opinia do tej pozycji została już przesłana.",
  problem: "Nie udało się zapisać opinii. Spróbuj później.",
  tresc: "Wpisz od 5 do 800 znaków bez adresów i linków.",
  kod: "Kod wysłany. Sprawdź również folder Spam i zakładkę Powiadomienia.",
  zly: "Nieprawidłowy kod. Wpisz ponownie sześć cyfr z ostatniej wiadomości.",
  wygasl: "Kod wygasł lub został już użyty. Poproś o nowy.",
  proby: "Wykorzystano pięć prób. Poproś o nowy kod.",
  limit:
    "Odczekaj minutę przed kolejną wysyłką. Możesz otrzymać maksymalnie sześć kodów na godzinę.",
  blad: "Nie udało się wysłać kodu. Spróbuj za minutę lub napisz do nas.",
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ stan?: string }>;
}) {
  const { token } = await params,
    { stan = "" } = await searchParams;
  const book = await purchase(token);
  if (!book)
    return (
      <section className="wrap paper narrow">
        <h1>Link jest niedostępny</h1>
        <p>
          Sprawdź dane zamówienia w sekcji{" "}
          <Link href="/konto">Moje e-booki</Link>.
        </p>
      </section>
    );
  const access = await verified(book.owner);
  const pending =
    (await cookies()).has("sc_code") && !["proby", "wygasl"].includes(stan);
  return (
    <section className="wrap paper narrow">
      <h1>{access ? "Twój e-book" : "Potwierdź dostęp"}</h1>
      <div
        className="box"
        style={{ display: "grid", gap: "1.2rem", justifyItems: "start" }}
      >
        <h2 style={{ fontSize: "clamp(1.6rem,4vw,2.4rem)" }}>{book.name}</h2>
        {access ? (
          <>
            <p>
              Na każdej stronie PDF znajdziesz swój adres e-mail. Zachowaj plik
              do własnego użytku.
            </p>
            <a className="cta" href={"/pobierz/" + token + "/plik"} download>
              Pobierz PDF
            </a>
            <details
              className="w-full text-left"
              open={["opinia", "istnieje", "problem", "tresc"].includes(stan)}
            >
              <summary className="cursor-pointer">Oceń e-book</summary>
              {["opinia", "istnieje", "problem", "tresc"].includes(stan) && (
                <p role="status">{messages[stan]}</p>
              )}
              {!["opinia", "istnieje"].includes(stan) && (
                <form action={review.bind(null, token)} className="grid gap-3">
                  <label>
                    Ocena
                    <select name="stars" required defaultValue="">
                      <option value="" disabled>
                        Wybierz ocenę
                      </option>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option value={n} key={n}>
                          {n}/5
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Twoja opinia
                    <textarea
                      name="body"
                      minLength={5}
                      maxLength={800}
                      required
                      placeholder="Pomiń dane osobowe i linki."
                    />
                  </label>
                  <label>
                    <input name="publish" type="checkbox" required /> Zgadzam
                    się na publikację oceny i treści bez mojego nazwiska.
                  </label>
                  <button className="cta">Prześlij opinię</button>
                </form>
              )}
            </details>
            <form action={forget.bind(null, token)}>
              <button type="submit" style={{ textDecoration: "underline" }}>
                Zapomnij tę przeglądarkę
              </button>
            </form>
          </>
        ) : (
          <>
            <p>
              {pending
                ? "Wpisz kod z wiadomości w tej przeglądarce. Kod jest ważny 10 minut."
                : "Wyślemy sześciocyfrowy kod na adres e-mail podany przy zakupie."}
            </p>
            {Object.hasOwn(messages, stan) && (
              <p role="status">{messages[stan]}</p>
            )}
            {pending && (
              <form
                action={confirmCode.bind(null, token)}
                style={{ display: "grid", gap: "1rem", justifyItems: "start" }}
              >
                <label>
                  Kod z e-maila
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    placeholder="000000"
                    style={{
                      letterSpacing: ".3em",
                      maxWidth: "15rem",
                      display: "block",
                    }}
                  />
                </label>
                <label>
                  <input type="checkbox" name="remember" /> Zapamiętaj tę
                  przeglądarkę na 30 dni
                </label>
                <button className="cta">Potwierdź kod</button>
              </form>
            )}
            <form action={requestCode.bind(null, token)}>
              <button
                className={pending ? "" : "cta"}
                style={pending ? { textDecoration: "underline" } : {}}
              >
                {pending ? "Wyślij kod ponownie" : "Wyślij kod"}
              </button>
            </form>
          </>
        )}
        <Link href="/#kontakt">Potrzebujesz pomocy?</Link>
      </div>
    </section>
  );
}
