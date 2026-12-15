import test from "node:test";
import assert from "node:assert/strict";
import {
  wompiLiveConfig,
  issueWompiReviewCookie,
  wompiReviewAccess,
  wompiLiveCheckoutAllowed,
  validWompiPaymentToken,
} from "../src/lib/wompi-live.ts";
import {
  wompiManagementAccess,
  validWompiManagementAccess,
  wompiManagementUrl,
} from "../src/lib/wompi-management-link.ts";
import { authenticEvent, sha256 } from "../src/lib/wompi-security.ts";
import {
  validNotice,
  donationMessage,
  deliverDonationEmail,
} from "../src/lib/donation-messages.ts";
const id = "12345678-1234-1234-1234-123456789012";
const now = Date.parse("2026-12-15T22:00:00Z");
const env = {
  VERCEL_ENV: "production",
  WOMPI_LIVE_PUBLIC_KEY: "pub_prod_fixture",
  WOMPI_LIVE_PRIVATE_KEY: "prv_prod_fixture",
  WOMPI_LIVE_EVENTS_SECRET: "prod_events_fixture",
  WOMPI_LIVE_INTEGRITY_SECRET: "prod_integrity_fixture",
  PAYPAL_LIVE_DATABASE_URL:
    "postgresql://fixture:fixture@ep-live.example.test/live",
  DATABASE_URL: "postgresql://fixture:fixture@ep-test.example.test/test",
  WOMPI_MANAGEMENT_LINK_SECRET: "a".repeat(64),
  WOMPI_LIVE_REVIEW_TOKEN: "b".repeat(64),
  WOMPI_LIVE_CHECKOUT_STAGE: "review",
  WOMPI_LIVE_REVIEW_EXPIRES_AT: "2027-01-14T22:00:00Z",
};
test("live Wompi refuses Preview, mixed keys, shared Sandbox database and missing durable key", () => {
  assert.equal(wompiLiveConfig(env)?.environment, "production");
  for (const change of [
    { VERCEL_ENV: "preview" },
    { WOMPI_LIVE_PRIVATE_KEY: "prv_test_fixture" },
    { WOMPI_LIVE_EVENTS_SECRET: "test_events_fixture" },
    { WOMPI_MANAGEMENT_LINK_SECRET: "" },
    { PAYPAL_LIVE_DATABASE_URL: env.DATABASE_URL },
  ])
    assert.equal(wompiLiveConfig({ ...env, ...change }), null);
});
test("review invitation is scoped, expires, and does not grant public checkout", () => {
  const cookie = issueWompiReviewCookie(env.WOMPI_LIVE_REVIEW_TOKEN, env, now)!;
  assert.ok(cookie.includes("HttpOnly; Secure; SameSite=Lax"));
  assert.equal(wompiReviewAccess(cookie, env, now), true);
  assert.equal(
    wompiReviewAccess(
      cookie,
      { ...env, WOMPI_LIVE_REVIEW_TOKEN: "c".repeat(64) },
      now,
    ),
    false,
  );
  assert.equal(
    wompiReviewAccess(
      cookie,
      env,
      Date.parse(env.WOMPI_LIVE_REVIEW_EXPIRES_AT),
    ),
    false,
  );
  assert.equal(issueWompiReviewCookie("wrong", env, now), null);
  assert.equal(
    wompiLiveCheckoutAllowed(
      new Request("https://fundacionalmaarcoiris.org/api/wompi/live", {
        headers: { host: "fundacionalmaarcoiris.org" },
      }),
      env,
    ),
    false,
  );
  assert.equal(
    wompiLiveCheckoutAllowed(
      new Request("https://evil.test/api/wompi/live", {
        headers: { host: "evil.test", cookie },
      }),
      env,
    ),
    false,
  );
});
test("payment-source tokens cannot cross environments or types", () => {
  assert.equal(
    validWompiPaymentToken("tok_prod_fixture", "CARD", "production"),
    true,
  );
  assert.equal(
    validWompiPaymentToken("tok_test_fixture", "CARD", "production"),
    false,
  );
  assert.equal(
    validWompiPaymentToken("nequi_prod_fixture", "CARD", "production"),
    false,
  );
  assert.equal(
    validWompiPaymentToken("tok_prod_fixture", "CARD", "sandbox"),
    false,
  );
});
test("production events require their production environment and signature", () => {
  const body = {
    environment: "prod",
    timestamp: 1797372000,
    data: { transaction: { id: "fixture", status: "APPROVED" } },
    signature: {
      properties: ["transaction.id", "transaction.status"],
      checksum: "",
    },
  };
  body.signature.checksum = sha256(
    `fixtureAPPROVED${body.timestamp}${env.WOMPI_LIVE_EVENTS_SECRET}`,
  );
  assert.equal(
    authenticEvent(body, env.WOMPI_LIVE_EVENTS_SECRET, null, "production"),
    true,
  );
  assert.equal(authenticEvent(body, env.WOMPI_LIVE_EVENTS_SECRET), false);
  assert.equal(
    authenticEvent(
      { ...body, environment: "test" },
      env.WOMPI_LIVE_EVENTS_SECRET,
      null,
      "production",
    ),
    false,
  );
});
const gift = {
  id,
  frequency: "monthly",
  environment: "production",
  lang: "es",
} as const;
test("durable management signature cannot authorize another gift, environment, frequency or PayPal", () => {
  const token = wompiManagementAccess(gift, env.WOMPI_MANAGEMENT_LINK_SECRET)!;
  assert.equal(
    validWompiManagementAccess(token, gift, env.WOMPI_MANAGEMENT_LINK_SECRET),
    true,
  );
  for (const change of [
    { id: "22345678-1234-1234-1234-123456789012" },
    { frequency: "once" },
    { environment: "sandbox" as const },
  ])
    assert.equal(
      validWompiManagementAccess(
        token,
        { ...gift, ...change },
        env.WOMPI_MANAGEMENT_LINK_SECRET,
      ),
      false,
    );
  assert.equal(
    validWompiManagementAccess(
      token.replace("w1-", "m1-"),
      gift,
      env.WOMPI_MANAGEMENT_LINK_SECRET,
    ),
    false,
  );
  assert.ok(
    wompiManagementUrl(gift, env.WOMPI_MANAGEMENT_LINK_SECRET)?.startsWith(
      `https://fundacionalmaarcoiris.org/es/donation/manage#${id}.w1-`,
    ),
  );
});
const notice = {
  provider: "wompi",
  environment: "production",
  reference: `WL-${id}-0`,
  amountMinor: 300000,
  currency: "COP",
  frequency: "monthly",
  cause: "general",
  lang: "es",
  email: "donor@example.test",
  occurredAt: "2026-12-15T22:00:00Z",
  status: "APPROVED",
} as const;
const mailEnv = {
  VERCEL_ENV: "production",
  PAYPAL_LIVE_EMAILS_ENABLED: "public",
  PAYPAL_LIVE_RESEND_API_KEY: "fixture-not-a-real-key",
  PAYPAL_LIVE_EMAIL_FROM: "webmaster@fundacionalmaarcoiris.org",
  PAYPAL_LIVE_EMAIL_START_AT: "2026-12-01T00:00:00Z",
  WOMPI_LIVE_EMAILS_ENABLED: "review",
};
test("monthly Wompi receipts include a donor-only bilingual management link and real-payment copy", async () => {
  for (const lang of ["es", "en"] as const) {
    const url = wompiManagementUrl(
      { ...gift, lang },
      env.WOMPI_MANAGEMENT_LINK_SECRET,
    )!;
    const mail = donationMessage({ ...notice, lang }, "donor", {
      managementUrl: url,
    });
    assert.ok(mail.text.includes(url));
    assert.ok(!mail.text.includes("PayPal"));
    assert.ok(!mail.text.includes("SANDBOX"));
    assert.ok(
      !donationMessage({ ...notice, lang }, "foundation", {
        managementUrl: url,
      }).text.includes("w1-"),
    );
    assert.ok(
      !donationMessage({ ...notice, frequency: "once", lang }, "donor", {
        managementUrl: url,
      }).text.includes("w1-"),
    );
  }
  await assert.rejects(
    deliverDonationEmail(notice, "donor", mailEnv, async () => {
      throw new Error("must not send");
    }),
    /management_link_required/,
  );
  let sent: any;
  const fake: typeof fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body));
    return Response.json({ id: "fixture-mail" });
  };
  await deliverDonationEmail(notice, "donor", mailEnv, fake, {
    managementUrl: wompiManagementUrl(gift, env.WOMPI_MANAGEMENT_LINK_SECRET)!,
  });
  assert.deepEqual(sent.to, ["donor@example.test"]);
  await deliverDonationEmail(notice, "foundation", mailEnv, fake);
  assert.deepEqual(sent.to, ["misiones@fundacionalmaarcoiris.org"]);
  assert.equal(
    (
      await deliverDonationEmail(
        notice,
        "foundation",
        { ...mailEnv, WOMPI_LIVE_EMAILS_ENABLED: "" },
        fake,
      )
    ).status,
    "disabled",
  );
});
test("cancellation confirmation is monthly, separately deduplicated and describes local scheduling truthfully", () => {
  const cancelled = {
    ...notice,
    reference: `WL-${id}`,
    status: "CANCELLED" as const,
  };
  assert.ok(validNotice(cancelled));
  assert.equal(validNotice({ ...cancelled, frequency: "once" }), null);
  for (const lang of ["es", "en"] as const) {
    const mail = donationMessage({ ...cancelled, lang }, "donor");
    assert.ok(!mail.text.includes("PayPal"));
    assert.ok(!mail.text.includes("w1-"));
  }
});
