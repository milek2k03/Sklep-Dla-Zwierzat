import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
if (!existsSync(".books/series/catalog.json"))
  throw Error("Brak lokalnego katalogu serii");
const env = {
  ...process.env,
  SC_SERIES_PREVIEW: "1",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
};
for (const key of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "RESEND_API_KEY",
  "RETURN_RESEND_API_KEY",
  "MARKETING_ENABLED",
  "NEWSLETTER_ENABLED",
  "NEXT_PUBLIC_META_PIXEL_ID",
  "NEXT_PUBLIC_GA_ID",
])
  env[key] = "";
const child = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3000"],
  { env, stdio: "inherit" },
);
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
