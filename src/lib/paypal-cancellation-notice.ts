import { donationEmail } from "./donations.ts";
import { validNotice } from "./donation-messages.ts";
import {
  samePayPalSubscription,
  safePayPalId,
  type PayPalContract,
} from "./paypal-security.ts";

type MonthlyGift = PayPalContract & {
  frequency: string;
  cause: string;
  lang: string;
  environment: "sandbox" | "production";
};

// Use only a canonical subscription fetched from PayPal, never a browser
// callback or the raw webhook body. The delivery worker rechecks stored state.
export function paypalCancellationNotice(sub: any, gift: MonthlyGift) {
  if (
    gift.frequency !== "monthly" ||
    sub?.status !== "CANCELLED" ||
    !safePayPalId(sub.id, true) ||
    !samePayPalSubscription(sub, gift)
  )
    return null;
  return validNotice({
    provider: "paypal",
    reference: sub.id,
    amountMinor: gift.amount,
    currency: gift.currency,
    frequency: "monthly",
    cause: gift.cause,
    lang: gift.lang,
    environment: gift.environment,
    email: donationEmail(sub.subscriber?.email_address),
    occurredAt: sub.status_update_time ?? sub.update_time,
    status: "CANCELLED",
  });
}
