import test from "node:test";
import assert from "node:assert/strict";
import { paypalCancellationNotice } from "../src/lib/paypal-cancellation-notice.ts";
import {
  validNotice,
  donationMessage,
  donationNoticeKey,
  deliverDonationEmail,
} from "../src/lib/donation-messages.ts";

const gift = {
  id: "11111111-1111-4111-8111-111111111111",
  subscription_id: "I-TESTSUBSCRIPTION",
  plan_id: "P-TESTMONTHLYPLAN",
  amount: 200,
  currency: "USD",
  frequency: "monthly",
  cause: "general",
  lang: "es",
  environment: "production" as const,
};
function subscription(status = "CANCELLED") {
  return {
    id: gift.subscription_id,
    custom_id: gift.id,
    plan_id: gift.plan_id,
    status,
    status_update_time: "2026-12-04T18:00:00Z",
    subscriber: { email_address: "donor@example.test" },
    plan: {
      billing_cycles: [
        {
          tenure_type: "REGULAR",
          sequence: 1,
          total_cycles: 0,
          frequency: { interval_unit: "MONTH", interval_count: 1 },
          pricing_scheme: {
            fixed_price: { currency_code: gift.currency, value: "2.00" },
          },
        },
      ],
      payment_preferences: { auto_bill_outstanding: false },
    },
  };
}
const emailEnv = {
  VERCEL_ENV: "production",
  PAYPAL_LIVE_EMAILS_ENABLED: "public",
  PAYPAL_LIVE_RESEND_API_KEY: "fixture-not-a-real-key",
  PAYPAL_LIVE_EMAIL_FROM: "webmaster@fundacionalmaarcoiris.org",
  PAYPAL_LIVE_EMAIL_START_AT: "2026-12-04T17:00:00Z",
};

test("only a confirmed cancellation of the matching monthly contract creates a notice", () => {
  for (const status of ["ACTIVE", "SUSPENDED", "APPROVAL_PENDING", "EXPIRED"])
    assert.equal(paypalCancellationNotice(subscription(status), gift), null);
  assert.equal(
    paypalCancellationNotice(subscription(), { ...gift, frequency: "once" }),
    null,
  );
  assert.equal(
    paypalCancellationNotice(subscription(), { ...gift, amount: 300 }),
    null,
  );
  assert.equal(
    paypalCancellationNotice(subscription(), { ...gift, currency: "EUR" }),
    null,
  );
  assert.equal(
    paypalCancellationNotice(subscription(), { ...gift, id: "other-donor" }),
    null,
  );
  assert.equal(
    paypalCancellationNotice(
      { ...subscription(), status_update_time: "bad-date" },
      gift,
    ),
    null,
  );
  const notice = paypalCancellationNotice(subscription(), gift)!;
  assert.equal(notice.status, "CANCELLED");
  assert.equal(notice.reference, gift.subscription_id);
  assert.equal(notice.email, "donor@example.test");
  assert.equal(notice.occurredAt, "2026-12-04T18:00:00.000Z");
  assert.equal(validNotice({ ...notice, frequency: "once" }), null);
  assert.equal(
    validNotice({ ...notice, provider: "wompi", currency: "COP" }),
    null,
  );
  assert.equal(
    validNotice({ ...notice, reference: "not-a-subscription" }),
    null,
  );
});

test("cancellation copy in both languages has the logo and does not claim payment or request registration", () => {
  for (const lang of ["es", "en"] as const) {
    for (const audience of ["donor", "foundation"] as const) {
      const notice = paypalCancellationNotice(subscription(), {
        ...gift,
        lang,
      })!;
      const message = donationMessage(notice, audience);
      assert.match(message.subject, /cancelad|cancelled/);
      assert.match(message.html, /images\/logo-email\.png/);
      assert.match(message.html, new RegExp(`<html lang="${lang}">`));
      assert.match(message.text, /I-TESTSUBSCRIPTION/);
      assert.match(message.text, /4.*2026|2026.*4/);
      assert.doesNotMatch(
        message.text,
        /SARLAFT|forms\.gle|aporte fue aprobado|gift was approved|confirma un pago|confirms a payment|refund|devoluci/i,
      );
      assert.doesNotMatch(message.subject, /Sandbox|prueba|Test gift/);
    }
  }
});

test("retries reuse cancellation keys and send independently to the confirmed donor and foundation", async () => {
  const notice = paypalCancellationNotice(subscription(), gift)!;
  const receipt = {
    ...notice,
    reference: "TESTPAYMENT1234",
    status: undefined,
  };
  const sent: { to: string[]; key: string | null; subject: string }[] = [];
  const mock: typeof fetch = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    const body = JSON.parse(String(options?.body));
    sent.push({
      to: body.to,
      subject: body.subject,
      key: new Headers(options?.headers).get("Idempotency-Key"),
    });
    return Response.json({ id: "fixture-resend" });
  };
  for (const audience of ["donor", "foundation", "donor"] as const)
    assert.equal(
      (await deliverDonationEmail(notice, audience, emailEnv, mock)).status,
      "sent",
    );
  assert.deepEqual(sent[0].to, ["donor@example.test"]);
  assert.deepEqual(sent[1].to, ["misiones@fundacionalmaarcoiris.org"]);
  assert.equal(sent[0].key, sent[2].key);
  assert.notEqual(sent[0].key, sent[1].key);
  assert.notEqual(donationNoticeKey(notice), donationNoticeKey(receipt));
  assert.equal(
    donationNoticeKey(notice),
    donationNoticeKey({ ...notice, occurredAt: "2026-12-04T19:00:00Z" }),
  );
});

test("invalid or missing payer email never becomes a recipient and review mode remains isolated", async () => {
  const notice = paypalCancellationNotice(
    {
      ...subscription(),
      subscriber: { email_address: "bad\r\nBcc:other@example.test" },
    },
    gift,
  )!;
  assert.equal(notice.email, null);
  assert.equal(
    (
      await deliverDonationEmail(notice, "donor", emailEnv, async () => {
        throw new Error("unexpected-send");
      })
    ).status,
    "skipped",
  );
  const valid = paypalCancellationNotice(subscription(), gift)!;
  const review = {
    ...emailEnv,
    PAYPAL_LIVE_EMAILS_ENABLED: "review",
    PAYPAL_LIVE_TEST_RECIPIENT: "webmaster@fundacionalmaarcoiris.org",
  };
  for (const audience of ["donor", "foundation"] as const)
    await deliverDonationEmail(
      valid,
      audience,
      review,
      async (_url, options) => {
        const body = JSON.parse(String(options?.body));
        assert.deepEqual(body.to, [review.PAYPAL_LIVE_TEST_RECIPIENT]);
        assert.ok(!JSON.stringify(body).includes(valid.email!));
        return Response.json({ id: "fixture" });
      },
    );
});
