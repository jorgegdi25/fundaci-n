import { createHmac } from "node:crypto";
import { secureEqual } from "./wompi-security.ts";

export const paypalReviewCookieName = "__Host-alma_paypal_review";
type Env = Record<string, string | undefined>;

function reviewSettings(env: Env, now: number) {
  const secret = env.PAYPAL_LIVE_REVIEW_TOKEN ?? "";
  const expires = Date.parse(env.PAYPAL_LIVE_REVIEW_EXPIRES_AT ?? "");
  if (
    env.VERCEL_ENV !== "production" ||
    env.PAYPAL_LIVE_CHECKOUT_STAGE !== "review" ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    !Number.isFinite(expires) ||
    expires <= now
  )
    return null;
  return { secret, expires };
}

function sessionValue(secret: string, expires: number) {
  return createHmac("sha256", secret)
    .update(`alma-paypal-review:${expires}`)
    .digest("hex");
}

export function paypalReviewAccess(
  cookie: string | null | undefined,
  env: Env,
  now = Date.now(),
) {
  const settings = reviewSettings(env, now);
  const value = cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${paypalReviewCookieName}=`))
    ?.slice(paypalReviewCookieName.length + 1);
  return Boolean(
    settings &&
    value &&
    /^[a-f0-9]{64}$/.test(value) &&
    secureEqual(value, sessionValue(settings.secret, settings.expires)),
  );
}

export function issuePayPalReviewCookie(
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
  const maxAge = Math.min(
    30 * 24 * 60 * 60,
    Math.floor((settings.expires - now) / 1000),
  );
  return `${paypalReviewCookieName}=${sessionValue(settings.secret, settings.expires)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
