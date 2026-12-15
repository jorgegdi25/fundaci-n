import { createHmac } from "node:crypto";
import { secureEqual, type WompiConfig } from "./wompi-security.ts";
import { separatePayPalDatabase } from "./paypal-live.ts";

type Env = Record<string, string | undefined>;
export const wompiReviewCookieName = "__Host-alma_wompi_review";
export function wompiLiveConfig(env: Env): WompiConfig | null {
  if (env.VERCEL_ENV !== "production") return null;
  const names = [
    "PUBLIC_KEY",
    "PRIVATE_KEY",
    "EVENTS_SECRET",
    "INTEGRITY_SECRET",
  ];
  const prefixes = [
    "pub_prod_",
    "prv_prod_",
    "prod_events_",
    "prod_integrity_",
  ];
  // Reuse previously supplied production credentials when already saved under
  // the original names; test prefixes still cannot pass the live validator.
  const values = names.map(
    (name) => (env[`WOMPI_LIVE_${name}`] ?? env[`WOMPI_${name}`])?.trim() ?? "",
  );
  if (
    values.some(
      (value, i) =>
        !value.startsWith(prefixes[i]) ||
        value.length <= prefixes[i].length ||
        /\s/.test(value),
    )
  )
    return null;
  const database = env.WOMPI_LIVE_DATABASE_URL ?? env.PAYPAL_LIVE_DATABASE_URL;
  if (
    !database ||
    !separatePayPalDatabase(database, env.DATABASE_URL) ||
    !/^[a-f0-9]{64}$/.test(env.WOMPI_MANAGEMENT_LINK_SECRET ?? "")
  )
    return null;
  return {
    environment: "production",
    apiUrl: "https://production.wompi.co/v1",
    publicKey: values[0],
    privateKey: values[1],
    eventsSecret: values[2],
    integritySecret: values[3],
  };
}
export function wompiLiveHost(host: string | null, env: Env) {
  return (
    env.VERCEL_ENV === "production" &&
    Boolean(
      host &&
      ["fundacionalmaarcoiris.org", "www.fundacionalmaarcoiris.org"].includes(
        host.toLowerCase(),
      ),
    )
  );
}
function reviewSettings(env: Env, now: number) {
  const secret = env.WOMPI_LIVE_REVIEW_TOKEN ?? "";
  const expires = Date.parse(env.WOMPI_LIVE_REVIEW_EXPIRES_AT ?? "");
  if (
    env.VERCEL_ENV !== "production" ||
    env.WOMPI_LIVE_CHECKOUT_STAGE !== "review" ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    !Number.isFinite(expires) ||
    expires <= now
  )
    return null;
  return { secret, expires };
}
function reviewSession(secret: string, expires: number) {
  return createHmac("sha256", secret)
    .update(`alma-wompi-live-review:v1:${expires}`)
    .digest("hex");
}
export function wompiReviewAccess(
  cookie: string | null | undefined,
  env: Env,
  now = Date.now(),
) {
  const settings = reviewSettings(env, now);
  const value = cookie
    ?.split(";")
    .map((v) => v.trim())
    .find((v) => v.startsWith(`${wompiReviewCookieName}=`))
    ?.slice(wompiReviewCookieName.length + 1);
  return Boolean(
    settings &&
    value &&
    /^[a-f0-9]{64}$/.test(value) &&
    secureEqual(value, reviewSession(settings.secret, settings.expires)),
  );
}
export function issueWompiReviewCookie(
  access: unknown,
  env: Env,
  now = Date.now(),
) {
  const settings = reviewSettings(env, now);
  if (
    !settings ||
    typeof access !== "string" ||
    !/^[a-f0-9]{64}$/.test(access) ||
    !secureEqual(access, settings.secret)
  )
    return null;
  return `${wompiReviewCookieName}=${reviewSession(settings.secret, settings.expires)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.min(30 * 86400, Math.floor((settings.expires - now) / 1000))}`;
}
export function wompiLiveCheckoutAllowed(request: Request, env: Env) {
  return (
    wompiLiveHost(
      request.headers.get("host") ?? new URL(request.url).host,
      env,
    ) &&
    (env.WOMPI_LIVE_CHECKOUT_STAGE === "public" ||
      (env.WOMPI_LIVE_CHECKOUT_STAGE === "review" &&
        wompiReviewAccess(request.headers.get("cookie"), env))) &&
    Boolean(wompiLiveConfig(env))
  );
}

export function validWompiPaymentToken(
  token: unknown,
  type: unknown,
  environment: "sandbox" | "production",
) {
  if (typeof token !== "string" || !["CARD", "NEQUI"].includes(String(type)))
    return false;
  const prefix = `${type === "CARD" ? "tok" : "nequi"}_${environment === "production" ? "prod" : "test"}_`;
  return (
    token.startsWith(prefix) &&
    /^[A-Za-z0-9_-]+$/.test(token) &&
    token.length > prefix.length &&
    token.length < 200
  );
}
