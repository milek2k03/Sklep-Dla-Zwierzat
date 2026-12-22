import { purchase, verified } from "@/lib/downloads";
import { localMode, privateFolder } from "@/lib/local-db";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { watermark } from "@/lib/watermark";
import { readFile } from "node:fs/promises";
import path from "node:path";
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
    const bytes = localMode()
      ? await readFile(path.join(privateFolder, file))
      : await (
          await createSupabaseServiceClient()
            .storage.from("ebooks")
            .download(file)
        ).data?.arrayBuffer();
    if (!bytes) throw Error("Missing file");
    const pdf = await watermark(new Uint8Array(bytes), book.email);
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
