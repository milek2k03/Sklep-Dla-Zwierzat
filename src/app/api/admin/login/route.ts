import { localMode } from "@/lib/local-db";
import {
  authenticate,
  verifyMigration,
  finishMigration,
  migrationPending,
  sessionCookie,
  sessionLifetime,
  localRequest,
} from "@/lib/local-auth";
import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  getClientIp,
  rejectCrossOriginRequest,
  rejectLargeRequest,
} from "@/lib/security";
import {
  createSupabaseServerClient,
  createSupabaseServiceClient,
} from "@/lib/supabase/server";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 12;
const LOGIN_EMAIL_LIMIT = 6;

export async function POST(request: NextRequest) {
  const invalidOrigin = rejectCrossOriginRequest(request);

  if (invalidOrigin) {
    return invalidOrigin;
  }

  const tooLarge = rejectLargeRequest(request, 8 * 1024);

  if (tooLarge) {
    return tooLarge;
  }

  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "INVALID_JSON", message: "Niepoprawny format danych." },
      { status: 400 },
    );
  }

  const email = getStringPayloadValue(payload, "email").toLowerCase();
  const password =
    typeof payload === "object" &&
    payload &&
    "password" in payload &&
    typeof payload.password === "string"
      ? payload.password
      : "";

  if (!email || !password) {
    return NextResponse.json(
      {
        error: "INVALID_CREDENTIALS",
        message: "Nieprawidłowy e-mail lub hasło.",
      },
      { status: 401 },
    );
  }

  const ip = getClientIp(request);
  const [ipLimit, emailLimit] = await Promise.all([
    checkRateLimit(`admin-login-ip:${ip}`, {
      limit: LOGIN_IP_LIMIT,
      windowMs: LOGIN_WINDOW_MS,
    }),
    checkRateLimit(`admin-login-email:${email}`, {
      limit: LOGIN_EMAIL_LIMIT,
      windowMs: LOGIN_WINDOW_MS,
    }),
  ]);

  if (!ipLimit.allowed || !emailLimit.allowed) {
    return NextResponse.json(
      {
        error: "TOO_MANY_REQUESTS",
        message: "Zbyt wiele prób logowania. Spróbuj ponownie za chwilę.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(
            ipLimit.retryAfter ?? emailLimit.retryAfter ?? 60,
          ),
        },
      },
    );
  }

  if (localMode()) {
    if (
      !localRequest(request.headers) ||
      !request.headers.get("origin") ||
      !z.email().safeParse(email).success ||
      password.length > 240
    )
      return NextResponse.json(
        { message: "Sprawdź dane logowania." },
        { status: 403 },
      );
    const token = await authenticate(
      email,
      password,
      getStringPayloadValue(payload, "code"),
    );
    if (!token)
      return NextResponse.json(
        { message: "Sprawdź e-mail, hasło lub kod aktywacyjny." },
        { status: 401 },
      );
    const response = NextResponse.json({ ok: true });
    response.cookies.set(sessionCookie, token, {
      httpOnly: true,
      sameSite: "strict",
      path: "/",
      maxAge: sessionLifetime,
    });
    return response;
  }
  if (
    migrationPending() &&
    (payload as { migrate?: boolean }).migrate === true
  ) {
    const host = request.headers.get("host") || "";
    if (
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
      request.headers.get("origin") !== "http://" + host ||
      request.headers.has("forwarded") ||
      !(await verifyMigration(email, password))
    ) {
      return NextResponse.json(
        { message: "Sprawdź dane lokalnego konta CMS." },
        { status: 401 },
      );
    }
    const service = createSupabaseServiceClient();
    const admins = await service
      .from("admin_profiles")
      .select("user_id")
      .limit(1);
    if (admins.error)
      return NextResponse.json(
        { message: "Nie udało się sprawdzić konta." },
        { status: 503 },
      );
    if (!admins.data.length) {
      const created = await service.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (created.error || !created.data.user)
        return NextResponse.json(
          {
            message:
              "Supabase nie utworzył konta. Sprawdź adres e-mail i wymagania hasła.",
          },
          { status: 400 },
        );
      const user_id = created.data.user.id;
      const profile = await service
        .from("admin_profiles")
        .insert({ user_id, role: "admin" });
      if (profile.error) {
        await service.auth.admin.deleteUser(user_id);
        return NextResponse.json(
          { message: "Nie udało się nadać roli administratora." },
          { status: 503 },
        );
      }
    }
    finishMigration();
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      {
        error: "INVALID_CREDENTIALS",
        message: "Nieprawidłowy e-mail lub hasło.",
      },
      { status: 401 },
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("admin_profiles")
    .select("role")
    .eq("user_id", data.user.id)
    .maybeSingle();

  if (profileError || profile?.role !== "admin") {
    await supabase.auth.signOut();

    return NextResponse.json(
      {
        error: "FORBIDDEN",
        message: "To konto nie ma dostępu do panelu admina.",
      },
      { status: 403 },
    );
  }

  return NextResponse.json({ ok: true });
}

function getStringPayloadValue(payload: unknown, key: string) {
  if (!payload || typeof payload !== "object" || !(key in payload)) {
    return "";
  }

  const value = (payload as Record<string, unknown>)[key];

  return typeof value === "string" ? value.trim().slice(0, 240) : "";
}
