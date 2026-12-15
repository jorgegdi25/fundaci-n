import { createHmac, timingSafeEqual } from "node:crypto";
import type { PayPalEnvironment } from "./paypal-live.ts";

const giftIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const managementAccessPattern = /^m1-[a-f0-9]{64}$/;
export function paypalManagementKeyConfigured(secret: string | undefined) {
  return typeof secret === "string" && /^[a-f0-9]{64}$/.test(secret);
}

// A separate, durable signing key keeps management links independent of the
// temporary review invitation and of PayPal credential rotations. Nothing in
// the outbox or URL query string stores this capability.
export function paypalManagementAccess(
  id: string,
  environment: PayPalEnvironment,
  secret: string | undefined,
) {
  if (!giftIdPattern.test(id) || !paypalManagementKeyConfigured(secret))
    return null;
  return `m1-${createHmac("sha256", secret!)
    .update(`alma-paypal-monthly-management:v1:${environment}:${id}`)
    .digest("hex")}`;
}

export function validPayPalManagementAccess(
  access: string,
  gift: { id: string; environment: PayPalEnvironment; frequency: string },
  secret: string | undefined,
) {
  if (gift.frequency !== "monthly" || !managementAccessPattern.test(access))
    return false;
  const expected = paypalManagementAccess(gift.id, gift.environment, secret);
  return Boolean(
    expected && timingSafeEqual(Buffer.from(expected), Buffer.from(access)),
  );
}

export function paypalManagementUrl(
  gift: {
    id: string;
    environment: PayPalEnvironment;
    frequency: string;
    lang: string;
  },
  secret: string | undefined,
) {
  if (gift.frequency !== "monthly" || !["es", "en"].includes(gift.lang))
    return null;
  const access = paypalManagementAccess(gift.id, gift.environment, secret);
  if (!access) return null;
  const host =
    gift.environment === "production"
      ? "fundacionalmaarcoiris.org"
      : "fundacion-alma-arcoiris.vercel.app";
  return `https://${host}/${gift.lang}/paypal/manage#${gift.id}.${access}`;
}
