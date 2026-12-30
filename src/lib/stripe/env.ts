export function getStripeEnv() {
  return {
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  };
}

export function hasStripeCheckoutEnv() {
  const { secretKey } = getStripeEnv();
  if (!secretKey) return false;
  const live = /^(sk|rk)_live_/.test(secretKey);
  if (process.env.VERCEL_ENV === "production") return live;
  if (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development")
    return /^(sk|rk)_test_/.test(secretKey);
  return true;
}

export function getStripeSecretKey() {
  const { secretKey } = getStripeEnv();

  if (!secretKey || !hasStripeCheckoutEnv()) {
    throw new Error("Brak klucza Stripe właściwego dla tego środowiska.");
  }

  return secretKey;
}

export function getStripeWebhookSecret() {
  const { webhookSecret } = getStripeEnv();

  if (!webhookSecret) {
    throw new Error("Brak STRIPE_WEBHOOK_SECRET w konfiguracji.");
  }

  return webhookSecret;
}
