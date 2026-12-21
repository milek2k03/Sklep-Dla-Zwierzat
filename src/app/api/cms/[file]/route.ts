import { readFile } from "node:fs/promises";
import path from "node:path";
import { folder } from "@/lib/local-books";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  if (
    process.env.NODE_ENV === "development" &&
    /^[a-f0-9-]{36}\.webp$/.test(file)
  ) {
    const bytes = await readFile(path.join(folder, file)).catch(() => null);
    if (bytes)
      return new Response(new Uint8Array(bytes), {
        headers: { "Content-Type": "image/webp" },
      });
  }
  return new Response(null, { status: 404 });
}
