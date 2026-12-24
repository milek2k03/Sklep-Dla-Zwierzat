"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { resendBook } from "@/app/admin/resend";
export function ResendBook({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="mt-3 w-full rounded-lg border p-3"
      onClick={() =>
        start(async () => {
          try {
            toast(await resendBook(id));
          } catch {
            toast.error("Nie udało się potwierdzić wysyłki");
          }
        })
      }
    >
      {pending ? "Wysyłanie…" : "Wyślij e-book ponownie"}
    </button>
  );
}
