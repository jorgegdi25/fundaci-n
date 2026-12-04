import { giftResultPath } from "./gift-result-path.ts";
import {
  decimalCents,
  safePayPalId,
  type PayPalCurrency,
} from "./paypal-security.ts";
import type { Frequency } from "./donations.ts";

export type PayPalCheckoutIntent = {
  id: string;
  access: string;
  resultPath: string;
  amount: string;
  currency: PayPalCurrency;
} & (
  | { frequency: "once"; orderId: string; subscriptionId?: never }
  | { frequency: "monthly"; subscriptionId: string; orderId?: never }
);

export function paypalCheckoutOptions(frequency: Frequency) {
  return frequency === "once"
    ? { intent: "capture", vault: false }
    : { intent: "subscription", vault: true };
}

// Never hand a subscription ID to a one-time button (or the reverse). The
// server echoes the validated financial contract, not browser-supplied labels.
export function readPayPalCheckoutIntent(
  value: unknown,
  expected: {
    frequency: Frequency;
    currency: PayPalCurrency;
    amount: string;
    lang: "es" | "en";
  },
): PayPalCheckoutIntent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result = value as Record<string, unknown>;
  if (
    typeof result.id !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(result.id) ||
    typeof result.access !== "string" ||
    !/^[a-f0-9]{64}$/.test(result.access) ||
    result.frequency !== expected.frequency ||
    result.currency !== expected.currency ||
    decimalCents(result.amount) !== decimalCents(expected.amount) ||
    decimalCents(expected.amount) === null ||
    result.resultPath !== giftResultPath(expected.lang, "paypal", result.id)
  )
    return null;
  if (
    expected.frequency === "once"
      ? !safePayPalId(result.orderId) || result.subscriptionId != null
      : !safePayPalId(result.subscriptionId, true) || result.orderId != null
  )
    return null;
  return result as PayPalCheckoutIntent;
}
