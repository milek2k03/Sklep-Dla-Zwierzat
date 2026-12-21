"use client";

import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { FormEvent, useState } from "react";

export function AdminLoginForm({
  migrate,
  local,
  setup,
}: {
  local: boolean;
  migrate: boolean;
  setup: boolean;
}) {
  const [code, setCode] = useState("");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password, code, migrate }),
      });
      const result = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setError(result?.message ?? "Nieprawidłowy e-mail lub hasło.");
        return;
      }

      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Nie udało się połączyć z panelem.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-[#eee7db] bg-white p-6 shadow-sm"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f5efe5] text-[#b65320]">
        <LockKeyhole className="h-5 w-5" aria-hidden="true" />
      </div>

      <h1 className="mt-5 text-3xl font-semibold tracking-tight text-[#1f1f1f]">
        {setup ? "Utwórz konto administratora" : "Panel admina"}
      </h1>
      <p className="mt-3 text-sm leading-6 text-[#6d675f]">
        {migrate
          ? "Podaj dotychczasowy e-mail i hasło lokalnego CMS. Po ich sprawdzeniu utworzymy konto administratora w Supabase z tymi samymi danymi."
          : setup
            ? "Wybierz własny e-mail i hasło do lokalnego CMS. Jednorazowy kod znajdziesz w pliku .books/kod-cms.txt w folderze projektu."
            : local
              ? "Zaloguj się do lokalnego panelu Szczypty Ciepła."
              : "Zaloguj się kontem administratora Supabase."}
      </p>

      <div className="mt-6 space-y-4">
        {setup && (
          <label className="block text-sm font-semibold">
            Kod aktywacyjny
            <input
              className="field-input mt-2"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="one-time-code"
              required
            />
          </label>
        )}
        <label className="block">
          <span className="text-sm font-semibold text-[#1f1f1f]">E-mail</span>
          <input
            className="field-input mt-2"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>

        <label className="block">
          <span className="text-sm font-semibold text-[#1f1f1f]">Hasło</span>
          <input
            className="field-input mt-2"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={setup ? 12 : undefined}
            maxLength={240}
            placeholder={setup ? "Minimum 12 znaków" : undefined}
            autoComplete={setup ? "new-password" : "current-password"}
            required
          />
        </label>
      </div>

      {error ? (
        <p className="mt-4 rounded-lg bg-[#fff1e8] p-3 text-sm font-medium text-[#a64022]">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#1f1f1f] px-6 text-sm font-semibold text-white transition hover:bg-[#34302d] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isLoading}
      >
        {isLoading
          ? "Logowanie…"
          : migrate
            ? "Utwórz konto w Supabase i zaloguj"
            : setup
              ? "Utwórz konto i zaloguj"
              : "Zaloguj"}
      </button>
    </form>
  );
}
