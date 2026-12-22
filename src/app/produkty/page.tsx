import { permanentRedirect } from "next/navigation";

export default async function Catalog({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kategoria?: string }>;
}) {
  const { q, kategoria } = await searchParams;
  const filters = new URLSearchParams();
  if (q) filters.set("q", q);
  if (kategoria) filters.set("kategoria", kategoria);
  permanentRedirect(
    "/" + (filters.size ? "?" + filters.toString() : "") + "#ebooki",
  );
}
