import test from "node:test";
import assert from "node:assert/strict";
import {
  paypalManagementAccess,
  paypalManagementUrl,
  validPayPalManagementAccess,
} from "../src/lib/paypal-management-link.ts";
import {
  donationMessage,
  deliverDonationEmail,
  validNotice,
  type DonationNotice,
} from "../src/lib/donation-messages.ts";

const secret = "b".repeat(64);
const gift = {
  id: "11111111-1111-4111-8111-111111111111",
  environment: "production" as const,
  frequency: "monthly",
  lang: "es",
};
const notice: DonationNotice = {
  provider: "paypal",
  reference: "TESTPAYMENT1234",
  amountMinor: 100,
  currency: "USD",
  frequency: "monthly",
  cause: "general",
  lang: "es",
  environment: "production",
  email: "donor@example.test",
  occurredAt: "2026-12-15T17:55:00Z",
};
const env = {
  VERCEL_ENV: "production",
  PAYPAL_LIVE_EMAILS_ENABLED: "public",
  PAYPAL_LIVE_RESEND_API_KEY: "fixture-not-real",
  PAYPAL_LIVE_EMAIL_FROM: "webmaster@fundacionalmaarcoiris.org",
  PAYPAL_LIVE_EMAIL_START_AT: "2026-11-01T00:00:00Z",
};

test("a management capability authorizes only its monthly gift and environment", () => {
  const access = paypalManagementAccess(gift.id, gift.environment, secret)!;
  assert.equal(validPayPalManagementAccess(access, gift, secret), true);
  for (const changed of [
    { ...gift, id: "22222222-2222-4222-8222-222222222222" },
    { ...gift, environment: "sandbox" as const },
    { ...gift, frequency: "once" },
  ])
    assert.equal(validPayPalManagementAccess(access, changed, secret), false);
  assert.equal(
    validPayPalManagementAccess(access, gift, "c".repeat(64)),
    false,
  );
  assert.equal(validPayPalManagementAccess(access, gift, undefined), false);
  assert.equal(
    validPayPalManagementAccess(access.slice(0, -1), gift, secret),
    false,
  );
  assert.equal(
    validPayPalManagementAccess("a".repeat(64), gift, secret),
    false,
  );
  assert.equal(
    paypalManagementAccess(gift.id, gift.environment, "short"),
    null,
  );
});

test("the durable link keeps its private capability in the fragment and requires no review invitation", () => {
  const link = paypalManagementUrl(gift, secret)!;
  const url = new URL(link);
  assert.equal(url.origin, "https://fundacionalmaarcoiris.org");
  assert.equal(url.pathname, "/es/paypal/manage");
  assert.equal(url.search, "");
  const [id, access] = url.hash.slice(1).split(".");
  assert.equal(id, gift.id);
  assert.equal(validPayPalManagementAccess(access, gift, secret), true);
  assert.equal(
    paypalManagementUrl({ ...gift, frequency: "once" }, secret),
    null,
  );
  assert.equal(
    paypalManagementUrl({ ...gift, lang: "../admin" }, secret),
    null,
  );
  assert.equal(
    new URL(paypalManagementUrl({ ...gift, environment: "sandbox" }, secret)!)
      .host,
    "fundacion-alma-arcoiris.vercel.app",
  );
  assert.doesNotMatch(link, /access=|review|client_secret|email/);
});

test("only the monthly donor's bilingual receipt contains the management capability", () => {
  for (const lang of ["es", "en"] as const) {
    const context = {
      managementUrl: paypalManagementUrl({ ...gift, lang }, secret)!,
    };
    const donor = donationMessage({ ...notice, lang }, "donor", context);
    const foundation = donationMessage(
      { ...notice, lang },
      "foundation",
      context,
    );
    assert.ok(donor.text.includes(context.managementUrl));
    assert.ok(donor.html.includes(context.managementUrl));
    assert.match(donor.text, /Abrirlo no cancela|Opening it does not cancel/);
    assert.doesNotMatch(
      foundation.text + foundation.html,
      /m1-|paypal\/manage/,
    );
    const once = donationMessage(
      { ...notice, lang, frequency: "once" },
      "donor",
      context,
    );
    assert.doesNotMatch(once.text + once.html, /m1-|paypal\/manage/);
    assert.equal(
      (validNotice({ ...notice, managementUrl: context.managementUrl }) as any)
        .managementUrl,
      undefined,
    );
  }
});

test("monthly email delivery cannot silently omit its management link or accept a foreign URL", async () => {
  let calls = 0;
  const mock: typeof fetch = async (_url, options) => {
    calls++;
    const body = JSON.parse(String(options?.body));
    assert.deepEqual(body.to, [notice.email]);
    assert.match(body.text, /paypal\/manage#/);
    return Response.json({ id: "fixture-message-id" });
  };
  await assert.rejects(
    deliverDonationEmail(notice, "donor", env, mock),
    /management_link_required/,
  );
  const managementUrl = paypalManagementUrl(gift, secret)!;
  for (const bad of [
    managementUrl.replace("fundacionalmaarcoiris.org", "example.test"),
    managementUrl.replace("https:", "http:"),
    managementUrl.replace("/es/", "/en/"),
    managementUrl.replace("/manage#", "/manage?track=1#"),
    managementUrl.replace("https://", "https://someone@"),
  ])
    await assert.rejects(
      deliverDonationEmail(notice, "donor", env, mock, { managementUrl: bad }),
      /invalid_donation_management_link/,
    );
  assert.equal(calls, 0);
  assert.equal(
    (await deliverDonationEmail(notice, "donor", env, mock, { managementUrl }))
      .status,
    "sent",
  );
  assert.equal(calls, 1);
});
