import { paypalLiveCheckoutAllowed, paypalLiveConfig } from "./paypal-live.ts";
import { wompiLiveConfig, wompiLiveHost } from "./wompi-live.ts";

// A combined production form is available only on the official domains and
// after BOTH providers have explicitly been released. Review cookies cannot
// turn this mode on, and a preview never receives production credentials.
export function publicDonationsEnabled(
  host: string | null,
  env: Record<string, string | undefined>,
) {
  return Boolean(
    env.PAYPAL_LIVE_CHECKOUT_STAGE === "public" &&
    env.WOMPI_LIVE_CHECKOUT_STAGE === "public" &&
    paypalLiveCheckoutAllowed(host, env) &&
    wompiLiveHost(host, env) &&
    paypalLiveConfig(env) &&
    wompiLiveConfig(env),
  );
}
