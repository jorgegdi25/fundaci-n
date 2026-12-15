import type { DonationChannel } from "./donation-channel.ts";

export function checkoutRoute(channel: DonationChannel, currency: string) {
  if (!["COP", "USD", "EUR"].includes(currency) || channel === "external")
    return null;
  const provider = currency === "COP" ? "wompi" : "paypal";
  if (channel === "live")
    return {
      provider,
      environment: "production" as const,
      endpoint: `/api/${provider}/live`,
    };
  if (channel === "paypal-live")
    return provider === "paypal"
      ? {
          provider,
          environment: "production" as const,
          endpoint: "/api/paypal/live",
        }
      : null;
  if (channel === "sandbox")
    return {
      provider,
      environment: "sandbox" as const,
      endpoint: provider === "wompi" ? "/api/donations" : "/api/paypal",
    };
  return null;
}
