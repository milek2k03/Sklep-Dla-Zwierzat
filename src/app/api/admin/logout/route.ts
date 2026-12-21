import { NextRequest, NextResponse } from "next/server";
import { database, localMode } from "@/lib/local-db";
import { digest, localRequest, sessionCookie } from "@/lib/local-auth";
export async function POST(req: NextRequest) {
  if (!localMode() || !localRequest(req.headers) || !req.headers.get("origin"))
    return new Response(null, { status: 403 });
  const token = req.cookies.get(sessionCookie)?.value;
  if (token)
    database()
      .prepare("delete from sessions where digest=?")
      .run(digest(token));
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(sessionCookie);
  return response;
}
