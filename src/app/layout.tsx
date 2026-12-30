import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/lora/wght-italic.css";
import { getPublishedProducts } from "@/lib/products";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Providers } from "@/components/Providers";
import "./globals.css";
import "./books.css";
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  ),
  title: {
    default: "Szczypta Ciepła • E-booki kulinarne",
    template: "%s | Szczypta Ciepła",
  },
  description:
    "E-booki kulinarne z przepisami na co dzień, planami tygodniowymi i interaktywnymi listami zakupów.",
  icons: { icon: "/icon.svg" },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const catalog = await getPublishedProducts({ includeAdminTests: true });
  return (
    <html lang="pl" data-scroll-behavior="smooth">
      <head>
        {!!process.env.NEXT_PUBLIC_SUPABASE_URL && (
          <link rel="preconnect" href={process.env.NEXT_PUBLIC_SUPABASE_URL} />
        )}
      </head>
      <body className="flex min-h-screen flex-col">
        <Header catalog={catalog.map((book) => book.slug)} />
        <main className="flex-1">{children}</main>
        <Footer />
        <Providers />
      </body>
    </html>
  );
}
