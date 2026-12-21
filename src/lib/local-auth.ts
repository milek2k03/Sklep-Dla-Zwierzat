import "server-only";
import { cookies } from "next/headers";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { database, folder, transaction } from "./local-db";
import { localHost } from "./local-books";
export const sessionCookie = "sc_local_admin";
export const sessionLifetime = 8 * 3600;
const setupPath = path.join(folder, "kod-cms.txt");
const migrationPath = path.join(folder, "supabase-init");
export function migrationPending() {
  return (
    process.env.NODE_ENV === "development" &&
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    existsSync(migrationPath) &&
    readFileSync(migrationPath, "utf8").trim() ===
      process.env.NEXT_PUBLIC_SUPABASE_URL
  );
}
export async function verifyMigration(email: string, password: string) {
  if (!migrationPending()) return false;
  const db = new DatabaseSync(path.join(folder, "szczypta.sqlite"), {
    readOnly: true,
  });
  try {
    const user = db.prepare("select * from admin where id=1").get();
    if (!user) return false;
    const key = await derive(password, String(user.salt));
    return (
      timingSafeEqual(key, Buffer.from(String(user.verifier), "hex")) &&
      user.email === email
    );
  } finally {
    db.close();
  }
}
export function finishMigration() {
  if (migrationPending()) unlinkSync(migrationPath);
}
export function localRequest(h: Headers) {
  const host = h.get("host"),
    origin = h.get("origin");
  const sameOrigin =
    !origin ||
    origin === "http://" + host ||
    (origin.startsWith("http://") &&
      localHost(origin.slice(7)) &&
      origin.split(":").at(-1) === host?.split(":").at(-1));
  return (
    localHost(host) &&
    !h.get("forwarded") &&
    sameOrigin &&
    h.get("sec-fetch-site") !== "cross-site"
  );
}
export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function needsSetup() {
  const db = database();
  if (db.prepare("select id from admin").get()) return false;
  if (!existsSync(setupPath)) {
    try {
      writeFileSync(setupPath, randomBytes(18).toString("base64url"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (err) {
      if (!existsSync(setupPath)) throw err;
    }
  }
  return true;
}
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 65536, r: 8, p: 2, maxmem: 128 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
export async function authenticate(
  email: string,
  password: string,
  code: string,
) {
  const db = database();
  const user = db.prepare("select * from admin where id=1").get();
  if (!user) {
    if (
      !existsSync(setupPath) ||
      password.length < 12 ||
      !code ||
      !timingSafeEqual(
        Buffer.from(digest(code)),
        Buffer.from(digest(readFileSync(setupPath, "utf8").trim())),
      )
    )
      return null;
    const salt = randomBytes(16).toString("hex"),
      verifier = (await derive(password, salt)).toString("hex");
    const result = db
      .prepare("insert or ignore into admin values(1,?,?,?)")
      .run(email, salt, verifier);
    if (!result.changes) return null;
    try {
      unlinkSync(setupPath);
    } catch {
      /* The account row also blocks repeated setup. */
    }
  } else {
    const verifier = await derive(password, String(user.salt));
    if (
      !timingSafeEqual(verifier, Buffer.from(String(user.verifier), "hex")) ||
      email !== user.email
    )
      return null;
  }
  const token = randomBytes(32).toString("base64url");
  transaction(() => {
    db.prepare("delete from sessions where expires<=?").run(Date.now());
    db.prepare("insert into sessions values(?,?)").run(
      digest(token),
      Date.now() + sessionLifetime * 1000,
    );
  });
  return token;
}
export async function adminEmail() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  return database()
    .prepare(
      "select email from admin where exists(select 1 from sessions where digest=? and expires>?)",
    )
    .get(digest(token), Date.now())?.email as string | undefined;
}
