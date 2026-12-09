import test from "node:test";
import assert from "node:assert/strict";
import {
  issuePayPalReviewCookie,
  paypalReviewAccess,
} from "../src/lib/paypal-live-review.ts";
import { paypalLiveCheckoutAllowed } from "../src/lib/paypal-live.ts";
import { validLiveMonthlyPlan } from "../src/lib/paypal-provisioning.ts";

const now = Date.parse("2026-11-30T23:00:00Z");
const secret = "a".repeat(64);
const env = {
  VERCEL_ENV: "production",
  VERCEL_URL: "review-immutable.vercel.app",
  PAYPAL_LIVE_CHECKOUT_STAGE: "review",
  PAYPAL_LIVE_REVIEW_TOKEN: secret,
  PAYPAL_LIVE_REVIEW_EXPIRES_AT: "2026-12-01T22:00:00Z",
};

test("official-domain review requires a valid, unexpired session; an invitation alone cannot enable public checkout", () => {
  const cookie = issuePayPalReviewCookie(secret, env, now)!;
  assert.ok(cookie.includes("HttpOnly; Secure; SameSite=Lax"));
  assert.ok(!cookie.includes(secret));
  assert.equal(paypalReviewAccess(cookie, env, now), true);
  assert.equal(
    paypalLiveCheckoutAllowed("fundacionalmaarcoiris.org", env),
    false,
  );
  assert.equal(
    paypalLiveCheckoutAllowed(
      "fundacionalmaarcoiris.org",
      env,
      paypalReviewAccess(cookie, env, now),
    ),
    true,
  );
  assert.equal(paypalLiveCheckoutAllowed("evil.example", env, true), false);
  for (const value of [null, "", "a", "b".repeat(64), secret + "extra"])
    assert.equal(issuePayPalReviewCookie(value, env, now), null);
  assert.equal(
    paypalReviewAccess(
      cookie,
      env,
      Date.parse(env.PAYPAL_LIVE_REVIEW_EXPIRES_AT),
    ),
    false,
  );
  for (const patch of [
    { VERCEL_ENV: "preview" },
    { PAYPAL_LIVE_CHECKOUT_STAGE: "" },
    { PAYPAL_LIVE_REVIEW_TOKEN: "b".repeat(64) },
    { PAYPAL_LIVE_REVIEW_EXPIRES_AT: "invalid" },
  ])
    assert.equal(paypalReviewAccess(cookie, { ...env, ...patch }, now), false);
  const tampered = cookie.replace(/=([a-f0-9])/, (_match, digit: string) =>
    digit === "a" ? "=b" : "=a",
  );
  assert.equal(paypalReviewAccess(tampered, env, now), false);
});

test("a review session lasts up to 30 days without extending the invitation deadline", () => {
  const day = 24 * 60 * 60 * 1000;
  const longReview = {
    ...env,
    PAYPAL_LIVE_REVIEW_EXPIRES_AT: new Date(now + 30 * day).toISOString(),
  };
  const cookie = issuePayPalReviewCookie(secret, longReview, now)!;
  assert.match(cookie, /Max-Age=2592000$/);
  assert.equal(paypalReviewAccess(cookie, longReview, now + 29 * day), true);
  assert.equal(paypalReviewAccess(cookie, longReview, now + 30 * day), false);
  assert.equal(
    issuePayPalReviewCookie(secret, longReview, now + 30 * day),
    null,
  );
  const lastHour = issuePayPalReviewCookie(
    secret,
    longReview,
    now + 30 * day - 60 * 60 * 1000,
  )!;
  assert.match(lastHour, /Max-Age=3600$/);
  const laterDeadline = {
    ...env,
    PAYPAL_LIVE_REVIEW_EXPIRES_AT: new Date(now + 60 * day).toISOString(),
  };
  assert.match(
    issuePayPalReviewCookie(secret, laterDeadline, now)!,
    /Max-Age=2592000$/,
  );
  assert.equal(
    paypalReviewAccess(
      cookie,
      {
        ...longReview,
        PAYPAL_LIVE_REVIEW_TOKEN: "b".repeat(64),
      },
      now,
    ),
    false,
  );
});

test("readiness rejects inactive plans, wrong currency or cadence and additional charges", () => {
  const plan = {
    product_id: "product-fixture",
    status: "ACTIVE",
    billing_cycles: [
      {
        frequency: { interval_unit: "MONTH", interval_count: 1 },
        tenure_type: "REGULAR",
        total_cycles: 0,
        pricing_scheme: {
          fixed_price: { currency_code: "USD", value: "1.00" },
        },
      },
    ],
    payment_preferences: { auto_bill_outstanding: false },
  };
  assert.equal(validLiveMonthlyPlan(plan, "product-fixture", "USD"), true);
  assert.equal(validLiveMonthlyPlan(plan, "other-product", "USD"), false);
  assert.equal(validLiveMonthlyPlan(plan, "product-fixture", "EUR"), false);
  assert.equal(
    validLiveMonthlyPlan(
      { ...plan, status: "INACTIVE" },
      "product-fixture",
      "USD",
    ),
    false,
  );
  assert.equal(
    validLiveMonthlyPlan(
      { ...plan, taxes: { percentage: "10" } },
      "product-fixture",
      "USD",
    ),
    false,
  );
  assert.equal(
    validLiveMonthlyPlan(
      {
        ...plan,
        payment_preferences: {
          ...plan.payment_preferences,
          setup_fee: { value: "1" },
        },
      },
      "product-fixture",
      "USD",
    ),
    false,
  );
  const yearly = structuredClone(plan);
  yearly.billing_cycles[0].frequency.interval_unit = "YEAR";
  assert.equal(validLiveMonthlyPlan(yearly, "product-fixture", "USD"), false);
  assert.equal(validLiveMonthlyPlan(null, "product-fixture", "USD"), false);
});
