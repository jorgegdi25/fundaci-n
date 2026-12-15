import { createHmac, timingSafeEqual } from "node:crypto";
type Gift = {
  id: string;
  frequency: string;
  environment: "production" | "sandbox";
  lang: string;
};
export function wompiManagementAccess(
  gift: Pick<Gift, "id" | "frequency" | "environment">,
  secret: string | undefined,
) {
  if (
    gift.frequency !== "monthly" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(gift.id) ||
    !/^[a-f0-9]{64}$/.test(secret ?? "")
  )
    return null;
  return `w1-${createHmac("sha256", secret!).update(`alma-wompi-monthly-management:v1:${gift.environment}:${gift.id}`).digest("hex")}`;
}
export function validWompiManagementAccess(
  access: string,
  gift: Pick<Gift, "id" | "frequency" | "environment">,
  secret: string | undefined,
) {
  const expected = wompiManagementAccess(gift, secret);
  return Boolean(
    expected &&
    /^w1-[a-f0-9]{64}$/.test(access) &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(access)),
  );
}
export function wompiManagementUrl(gift: Gift, secret: string | undefined) {
  const access = wompiManagementAccess(gift, secret);
  if (!access || !["es", "en"].includes(gift.lang)) return null;
  return `https://${gift.environment === "production" ? "fundacionalmaarcoiris.org" : "fundacion-alma-arcoiris.vercel.app"}/${gift.lang}/donation/manage#${gift.id}.${access}`;
}
