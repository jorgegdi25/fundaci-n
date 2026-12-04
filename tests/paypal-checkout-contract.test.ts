import test from "node:test";
import assert from "node:assert/strict";
import {
  paypalCheckoutOptions,
  readPayPalCheckoutIntent,
} from "../src/lib/paypal-checkout-contract.ts";
import { giftResultPath } from "../src/lib/gift-result-path.ts";

const id = "11111111-1111-4111-8111-111111111111";
const once = {
  frequency: "once" as const,
  currency: "USD" as const,
  amount: "2.00",
  lang: "es" as const,
};
const order = {
  id,
  access: "a".repeat(64),
  resultPath: giftResultPath("es", "paypal", id),
  frequency: "once",
  currency: "USD",
  amount: "2.00",
  orderId: "2GG279541U471931P",
};

test("one-time checkout never enables vault or accepts a preapproval subscription", () => {
  assert.deepEqual(paypalCheckoutOptions("once"), {
    intent: "capture",
    vault: false,
  });
  assert.ok(readPayPalCheckoutIntent(order, once));
  assert.equal(
    readPayPalCheckoutIntent(
      {
        ...order,
        frequency: "monthly",
        orderId: undefined,
        subscriptionId: "I-TESTSUBSCRIPTION",
      },
      once,
    ),
    null,
  );
  assert.equal(
    readPayPalCheckoutIntent(
      { ...order, subscriptionId: "I-TESTSUBSCRIPTION" },
      once,
    ),
    null,
  );
  assert.equal(
    readPayPalCheckoutIntent({ ...order, orderId: "I-TESTSUBSCRIPTION" }, once),
    null,
  );
});

test("the checkout result must preserve the reviewed amount, currency, owner and return page", () => {
  for (const change of [
    { amount: "3.00" },
    { currency: "EUR" },
    { frequency: undefined },
    { access: "" },
    { id: "other" },
    { resultPath: "https://example.com" },
    { resultPath: giftResultPath("en", "paypal", id) },
  ])
    assert.equal(readPayPalCheckoutIntent({ ...order, ...change }, once), null);
});

test("monthly checkout requires an explicit matching subscription and never accepts an order", () => {
  assert.deepEqual(paypalCheckoutOptions("monthly"), {
    intent: "subscription",
    vault: true,
  });
  const expected = {
    ...once,
    frequency: "monthly" as const,
    currency: "EUR" as const,
    lang: "en" as const,
  };
  const sub = {
    ...order,
    frequency: "monthly",
    currency: "EUR",
    orderId: undefined,
    subscriptionId: "I-TESTSUBSCRIPTION",
    resultPath: giftResultPath("en", "paypal", id),
  };
  assert.ok(readPayPalCheckoutIntent(sub, expected));
  assert.equal(readPayPalCheckoutIntent(order, expected), null);
  assert.equal(
    readPayPalCheckoutIntent({ ...sub, orderId: order.orderId }, expected),
    null,
  );
});
