import { getPublishedProducts } from "@/lib/products";
import { Hero } from "@/components/Hero";
import { ProductCard } from "@/components/ProductCard";
export const dynamic = "force-dynamic";
export default async function Home() {
  const books = await getPublishedProducts();
  if (!books.length) return <Hero books={[]} />;
  return (
    <>
      <Hero books={books.slice(0, 2)} />
      <section id="ebooki" className="wrap paper">
        <h2>Poznaj nasze e-booki</h2>
        <div className="shelf">
          {books.map((book) => (
            <ProductCard key={book.slug} book={book} />
          ))}
        </div>
      </section>
    </>
  );
}
