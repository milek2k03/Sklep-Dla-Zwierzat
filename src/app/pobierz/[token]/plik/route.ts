import { personalizedPdf, purchase, verified } from "@/lib/downloads";
import { NextResponse } from "next/server";
export const maxDuration = 60;
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const book = await purchase(token);
  if (!book) return new Response(null, { status: 404 });
  if (!(await verified(book.owner)))
    return NextResponse.redirect(new URL("/pobierz/" + token, req.url), 303);
  const file = book.slug + ".pdf";
  try {
    const pdf = await personalizedPdf(book.slug, book.email);
    if (!pdf) throw Error("Missing PDF");
    return new Response(new Blob([new Uint8Array(pdf)]).stream(), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="' + file + '"',
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return new Response(
      "Nie udało się przygotować PDF. Spróbuj ponownie lub skontaktuj się ze sklepem.",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }
}
