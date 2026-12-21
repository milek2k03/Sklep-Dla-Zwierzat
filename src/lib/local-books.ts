import "server-only";
import { stat } from "node:fs/promises";
import path from "node:path";
import type { Product } from "@/types/product";
import {
  folder,
  database,
  localMode,
  privateFolder,
  readRows,
} from "./local-db";
export { folder, privateFolder };
export async function readBooks(initial: Product[]): Promise<Product[]> {
  if (!localMode()) return initial;
  const list = readRows<Product>("products");
  return Promise.all(
    list.map(async (book) => {
      const pdf =
        /^[a-z0-9-]+$/.test(book.slug) &&
        (await stat(path.join(privateFolder, book.slug + ".pdf")).catch(
          () => null,
        ));
      return { ...book, hasPdf: !!pdf && pdf.isFile() && pdf.size > 0 };
    }),
  );
}
export function localHost(host: string | null) {
  return (
    process.env.NODE_ENV === "development" &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host || "")
  );
}
export async function contactAddressEmail() {
  const previous =
    process.env.ORDER_NOTIFICATION_EMAIL || "pawlyassista@gmail.com";
  return localMode()
    ? String(
        database()
          .prepare("select value from settings where key='contact'")
          .get()?.value ?? previous,
      )
    : previous;
}
