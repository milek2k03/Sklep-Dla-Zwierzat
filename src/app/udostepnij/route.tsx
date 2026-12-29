import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getPublishedProducts } from "@/lib/products";

export const dynamic = "force-dynamic";
export async function GET() {
  const books = (await getPublishedProducts()).slice(0, 3);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const covers = await Promise.all(
    books.map(async (b) => {
      if (!base || !b.imageUrl) return null;
      try {
        const url = new URL(b.imageUrl);
        if (
          url.origin !== new URL(base).origin ||
          !url.pathname.startsWith("/storage/v1/object/public/product-images/")
        )
          return null;
        const response = await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(3500),
        });
        if (!response.ok) return null;
        const png = await sharp(Buffer.from(await response.arrayBuffer()), {
          limitInputPixels: 30000000,
        })
          .resize(350, 480, { fit: "contain", background: "#fffaf4" })
          .png()
          .toBuffer();
        return "data:image/png;base64," + png.toString("base64");
      } catch {
        return null;
      }
    }),
  );
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        background: "#fff6e9",
        width: "100%",
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        color: "#341a12",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 58,
          fontWeight: 700,
          marginBottom: 22,
        }}
      >
        Szczypta Ciepła
      </div>
      <div style={{ display: "flex", gap: 32 }}>
        {covers
          .filter((src): src is string => !!src)
          .map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src.slice(-80)}
              alt=""
              src={src}
              width={310}
              height={425}
            />
          ))}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 30,
          color: "#8e432a",
          marginTop: 24,
        }}
      >
        E-booki kulinarne na co dzień
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=900" },
    },
  );
}
