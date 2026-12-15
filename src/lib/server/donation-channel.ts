import "server-only";
import { donationChannel } from "../donation-channel";
import { paypalLiveCheckoutAllowed, paypalLiveConfig } from "../paypal-live";
import { paypalReviewAccess } from "../paypal-live-review";
import { publicDonationsEnabled } from "../public-donations";

export function routedDonationChannel(
  host: string | null,
  cookie?: string | null,
) {
  if (publicDonationsEnabled(host, process.env)) return "live" as const;
  if (
    paypalLiveCheckoutAllowed(
      host,
      process.env,
      paypalReviewAccess(cookie, process.env),
    ) &&
    paypalLiveConfig(process.env)
  )
    return "paypal-live" as const;
  return donationChannel(host, [
    process.env.VERCEL_URL ?? "",
    process.env.VERCEL_BRANCH_URL ?? "",
  ]);
}

export function requestDonationChannel(request: Request) {
  return routedDonationChannel(
    request.headers.get("host") ?? new URL(request.url).host,
    request.headers.get("cookie"),
  );
}
