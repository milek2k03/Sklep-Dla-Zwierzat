// Old local bearer links must never return the original PDF.
export function GET() {
  return new Response("Otwórz Moje e-booki, aby ponownie pobrać plik.", {
    status: 410,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
