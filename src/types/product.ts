export type ProductCategory = string;

export type Product = {
  bundle?: import("@/lib/bundles").Bundle | null;
  edition?: {
    volume: number;
    subtitle: string;
    pages: number;
    recipes: number;
    lists: number;
    chapters: string[];
    notice: string;
    accent: string;
  };
  id: string;
  slug: string;
  name: string;
  price: number;
  rankedPrice?: boolean;
  purchasePrice?: number;
  compareAtPrice?: number;
  category: ProductCategory;
  rating: number;
  reviewCount: number;
  description: string;
  tag?: string;
  features: string[];
  isActive?: boolean;
  isBundle?: boolean;
  hasPdf?: boolean;
  imageUrl?: string;
  imageUrls?: string[];
};
