import test from "node:test";
import assert from "node:assert/strict";
import { publicDonationsEnabled } from "../src/lib/public-donations.ts";
import { checkoutRoute } from "../src/lib/checkout-routing.ts";
import {
  wompiLiveCheckoutAllowed,
  issueWompiReviewCookie,
} from "../src/lib/wompi-live.ts";
import { liveFeatureEnabled } from "../src/lib/live-stages.ts";
import { deliverDonationEmail } from "../src/lib/donation-messages.ts";
const env = {
  VERCEL_ENV: "production",
  PAYPAL_LIVE_CHECKOUT_STAGE: "public",
  WOMPI_LIVE_CHECKOUT_STAGE: "public",
  PAYPAL_LIVE_CLIENT_ID: "fixture",
  PAYPAL_LIVE_CLIENT_SECRET: "fixture",
  PAYPAL_LIVE_MERCHANT_ID: "fixture",
  PAYPAL_LIVE_PLAN_USD: "fixture",
  PAYPAL_LIVE_PLAN_EUR: "fixture",
  PAYPAL_LIVE_WEBHOOK_ID: "fixture",
  PAYPAL_LIVE_DATABASE_URL:
    "postgresql://fixture:fixture@ep-live.example.test/live",
  DATABASE_URL: "postgresql://fixture:fixture@ep-sandbox.example.test/test",
  WOMPI_LIVE_PUBLIC_KEY: "pub_prod_fixture",
  WOMPI_LIVE_PRIVATE_KEY: "prv_prod_fixture",
  WOMPI_LIVE_INTEGRITY_SECRET: "prod_integrity_fixture",
  WOMPI_LIVE_EVENTS_SECRET: "prod_events_fixture",
  WOMPI_MANAGEMENT_LINK_SECRET: "a".repeat(64),
};
test("public combined checkout is explicitly released on the official domains without any invitation", () => {
  for (const host of [
    "fundacionalmaarcoiris.org",
    "www.fundacionalmaarcoiris.org",
  ]) {
    assert.equal(publicDonationsEnabled(host, env), true);
    assert.equal(
      wompiLiveCheckoutAllowed(
        new Request(`https://${host}/api/wompi/live`, { headers: { host } }),
        env,
      ),
      true,
    );
  }
  assert.equal(issueWompiReviewCookie("b".repeat(64), env), null);
  assert.equal(
    publicDonationsEnabled("fundacionalmaarcoiris.org", {
      ...env,
      WOMPI_LIVE_REVIEW_EXPIRES_AT: "2000-01-01T00:00:00Z",
    }),
    true,
  );
});
test("no review cookie, malformed host, partial release or missing production credential opens the combined checkout", () => {
  for (const host of [
    null,
    "localhost:3000",
    "fundacionalmaarcoiris.org:3000",
    "fundacionalmaarcoiris.org.evil.test",
    "fundacionalmaarcoiris.org/path",
    " fundacionalmaarcoiris.org",
    "unrelated.vercel.app",
  ])
    assert.equal(publicDonationsEnabled(host, env), false, String(host));
  for (const change of [
    { VERCEL_ENV: "preview" },
    { VERCEL_ENV: "development" },
    { PAYPAL_LIVE_CHECKOUT_STAGE: "review" },
    { WOMPI_LIVE_CHECKOUT_STAGE: "review" },
    { PAYPAL_LIVE_CLIENT_SECRET: "" },
    { WOMPI_LIVE_PRIVATE_KEY: "prv_test_fixture" },
    { WOMPI_MANAGEMENT_LINK_SECRET: "" },
    { PAYPAL_LIVE_DATABASE_URL: env.DATABASE_URL },
  ])
    assert.equal(
      publicDonationsEnabled("fundacionalmaarcoiris.org", {
        ...env,
        ...change,
      }),
      false,
    );
  const review = { ...env, WOMPI_LIVE_CHECKOUT_STAGE: "review" };
  assert.equal(
    wompiLiveCheckoutAllowed(
      new Request("https://fundacionalmaarcoiris.org/api/wompi/live", {
        headers: { host: "fundacionalmaarcoiris.org" },
      }),
      review,
    ),
    false,
  );
});
test("all public currencies use the proper live endpoint and never fall through to Sandbox", () => {
  for (const [currency, provider] of [
    ["COP", "wompi"],
    ["USD", "paypal"],
    ["EUR", "paypal"],
  ])
    assert.deepEqual(checkoutRoute("live", currency), {
      provider,
      environment: "production",
      endpoint: `/api/${provider}/live`,
    });
  assert.equal(checkoutRoute("live", "GBP"), null);
  assert.equal(checkoutRoute("external", "COP"), null);
  assert.equal(checkoutRoute("paypal-live", "COP"), null);
  assert.equal(checkoutRoute("paypal-live", "USD")?.environment, "production");
  assert.deepEqual(checkoutRoute("sandbox", "COP"), {
    provider: "wompi",
    environment: "sandbox",
    endpoint: "/api/donations",
  });
  assert.equal(checkoutRoute("sandbox", "EUR")?.endpoint, "/api/paypal");
});
test("review and public opt-ins preserve Wompi's scheduler and mail while disabled/unknown stages stay closed", () => {
  assert.equal(liveFeatureEnabled("review"), true);
  assert.equal(liveFeatureEnabled("public"), true);
  for (const value of [undefined, "", "sandbox", "true", "production"])
    assert.equal(liveFeatureEnabled(value), false);
});
test("Wompi public cancellation sends separate donor and foundation notices through the live mail configuration", async () => {
  const mail = {
    VERCEL_ENV: "production",
    PAYPAL_LIVE_EMAILS_ENABLED: "public",
    PAYPAL_LIVE_EMAIL_FROM: "webmaster@fundacionalmaarcoiris.org",
    PAYPAL_LIVE_RESEND_API_KEY: "fixture-not-a-real-key",
    PAYPAL_LIVE_EMAIL_START_AT: "2026-12-01T00:00:00Z",
    WOMPI_LIVE_EMAILS_ENABLED: "public",
  };
  const notice = {
    provider: "wompi",
    reference: "WL-12345678-1234-1234-1234-123456789012",
    amountMinor: 300000,
    currency: "COP",
    frequency: "monthly",
    cause: "general",
    lang: "es",
    email: "donor@example.test",
    environment: "production",
    occurredAt: "2026-12-15T22:00:00Z",
    status: "CANCELLED",
  } as const;
  const requests: any[] = [];
  const fake: typeof fetch = async (_url, init) => {
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({ id: "fixture-cancellation" });
  };
  for (const audience of ["donor", "foundation"] as const)
    assert.equal(
      (await deliverDonationEmail(notice, audience, mail, fake)).status,
      "sent",
    );
  assert.deepEqual(
    requests.map((r) => r.to),
    [["donor@example.test"], ["misiones@fundacionalmaarcoiris.org"]],
  );
  assert.ok(
    requests.every(
      (r) => r.html.includes("logo-email.png") && !r.text.includes("PayPal"),
    ),
  );
  assert.equal(
    (
      await deliverDonationEmail(
        notice,
        "donor",
        { ...mail, WOMPI_LIVE_EMAILS_ENABLED: "" },
        fake,
      )
    ).status,
    "disabled",
  );
});
