import { createHash } from "node:crypto";
import { donationEmail } from "../donations.ts";

// Only called after authenticating the gift and checking the provider.
// Keep the address server-side. No new identifiers are stored in the database.
export function enhancedConversionFields(
  body: Record<string, unknown>,
  gift: { environment: string; status: string; cancelled: boolean },
  email: unknown,
  stage: string | undefined,
) {
  if (
    stage !== "public" ||
    body.action !== "status" ||
    body.enhancedConversions !== true ||
    (typeof body.access === "string" && /^(m1|w1)-/.test(body.access)) ||
    gift.environment !== "production" ||
    gift.cancelled ||
    !["APPROVED", "COMPLETED"].includes(gift.status)
  )
    return {};
  const address = donationEmail(email)?.toLowerCase();
  if (!address) return {};
  const [name, domain] = address.split("@");
  const local =
    domain === "gmail.com" || domain === "googlemail.com"
      ? name.replaceAll(".", "")
      : name;
  if (!local) return {};
  return {
    emailHash: createHash("sha256")
      .update(local + "@" + domain)
      .digest("hex"),
  };
}
