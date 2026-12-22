import { CartView } from "@/components/CartView";
import { getPublishedProducts } from "@/lib/products";
export const dynamic = "force-dynamic";
export default async function Page() {
  return (
    <CartView
      books={await getPublishedProducts({ includeAdminTests: true })}
      checkout={true}
      preview={process.env.NODE_ENV === "development"}
    />
  );
}
