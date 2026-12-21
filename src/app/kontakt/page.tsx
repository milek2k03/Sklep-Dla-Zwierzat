import { contactAddressEmail } from "@/lib/local-books";
export const dynamic = "force-dynamic";
import Link from "next/link";

export default async function Contact() {
  const email = await contactAddressEmail();
  return (
    <section className="wrap paper narrow">
      <h1>Kontakt</h1>
      <p className="subtitle">
        Masz pytanie o e-book lub potrzebujesz pomocy z pobraniem?
      </p>
      <p>
        Napisz na <a href={"mailto:" + email}>{email}</a>. W sprawie zakupu
        dołącz numer zamówienia.
      </p>
      <Link className="cta" href="/konto">
        Moje e-booki
      </Link>
    </section>
  );
}
