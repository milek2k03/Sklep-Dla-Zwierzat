import type { Product } from "@/types/product";
export const products: Product[] = [
  {
    slug: "na-co-dzien",
    name: "Na co dzień",
    description: "Obiady i posiłki do pracy",
    chapters:
      "Makarony i kluski, dania na zimno do pracy, kurczak i indyk, mięso i ryby, ryż i kasze, przy kuchennym stole, prosto z piekarnika, zupy i kremy.",
  },
  {
    slug: "lekko-i-fit",
    name: "Lekko i fit",
    description: "Śniadania, obiady i kolacje",
    chapters:
      "Przepisy na dwie porcje z informacją o kaloriach, białku, tłuszczach i węglowodanach na porcję.",
  },
].map(({ slug, name, description, chapters }) => ({
  slug,
  name,
  description,
  id: "SC-" + slug.toUpperCase(),
  category: name,
  price: 0,
  hasPdf: false,
  rating: 0,
  reviewCount: 0,
  features: [
    "61 przepisów",
    "10 planów tygodniowych",
    "100 stron",
    "8 rozdziałów",
    "Interaktywne listy zakupów",
    chapters,
  ],
}));
