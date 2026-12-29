import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { createHash } from "node:crypto";
import { enhancedConversionFields } from "../src/lib/server/enhanced-conversion.ts";
import {
  consentCommand,
  consentStorageKey,
  linkMeasurement,
  measurementHost,
  measurementBootstrap,
  publicMeasurementPage,
  measurementPath,
  parseMeasurementConsent,
  readMeasurementConsent,
  storedMeasurementConsent,
  trackCompletedDonation,
  trackEvent,
} from "../src/lib/measurement.ts";

test("the banner remembers a rejection while measurement defaults to denied", () => {
  const denied = { analytics: false, marketing: false };
  let value: string | null = null;
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => (key === consentStorageKey ? value : null),
    },
  });
  try {
    for (value of [null, "{", '{"marketing":true}']) {
      assert.equal(storedMeasurementConsent(), null);
      assert.deepEqual(readMeasurementConsent(), denied);
    }
    for (const choice of [
      denied,
      { analytics: true, marketing: false },
      { analytics: false, marketing: true },
      { analytics: true, marketing: true },
      denied,
    ]) {
      value = JSON.stringify(choice);
      assert.deepEqual(storedMeasurementConsent(), choice);
      assert.deepEqual(readMeasurementConsent(), choice);
    }
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("measurement excludes previews and private route and query data", () => {
  assert.equal(measurementHost("fundacionalmaarcoiris.org"), true);
  assert.equal(measurementHost("www.fundacionalmaarcoiris.org"), true);
  assert.equal(measurementHost("fundacion-alma-arcoiris.vercel.app"), false);
  assert.equal(measurementHost("localhost"), false);
  assert.equal(
    measurementPath("/es/proyectos/el-cairo"),
    "/es/proyectos/el-cairo",
  );
  assert.equal(measurementPath("/es/donation/manage/private-token"), "/es");
  assert.equal(measurementPath("/en/paypal/result"), "/en");
  assert.equal(measurementPath("/es/donar?email=private@example.test"), "/es");
  assert.equal(
    parseMeasurementConsent({ analytics: "yes", marketing: true }),
    null,
  );
  assert.deepEqual(consentCommand({ analytics: true, marketing: false }), {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  assert.deepEqual(consentCommand({ analytics: true, marketing: true }), {
    analytics_storage: "granted",
    ad_storage: "granted",
    ad_user_data: "granted",
    ad_personalization: "granted",
  });
});

test("contact events describe actions without retaining contact or message values", () => {
  const phone = linkMeasurement("tel:+573044989707", null);
  const email = linkMeasurement(
    "mailto:private@example.test?body=private",
    null,
  );
  assert.deepEqual(phone, { event: "phone_click" });
  assert.deepEqual(email, { event: "email_click" });
  assert.deepEqual(
    linkMeasurement("https://wa.me/573044989707?text=private", null),
    {
      event: "whatsapp_click",
      fields: { link_context: "direct" },
    },
  );
  assert.deepEqual(
    linkMeasurement("https://chat.whatsapp.com/private-invite", null),
    {
      event: "whatsapp_click",
      fields: { link_context: "community" },
    },
  );
  assert.deepEqual(
    linkMeasurement("mailto:x@example.test", "volunteer_application"),
    {
      event: "volunteer_application",
    },
  );
  assert.equal(
    linkMeasurement("https://checkout.wompi.co/p/?reference=private", null),
    null,
  );
  assert.equal(linkMeasurement("https://example.test", null), null);
  assert.equal(linkMeasurement("https://[", null), null);
  assert.deepEqual(
    linkMeasurement("https://checkout.wompi.co/l/bfXo9h", null),
    {
      event: "donation_started",
      fields: { payment_provider: "wompi", donation_frequency: "once" },
    },
  );
});

test("measurement requires consent and counts only verified real gifts once", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
  const browser = {
    location: {
      hostname: "fundacionalmaarcoiris.org",
      pathname: "/es",
      origin: "https://fundacionalmaarcoiris.org",
    },
    dataLayer: [] as unknown[],
  };
  Object.assign(globalThis, {
    window: browser,
    localStorage: storage,
    sessionStorage: storage,
  });
  try {
    assert.equal(trackEvent("donation_started"), false);
    storage.setItem(
      consentStorageKey,
      JSON.stringify({ analytics: true, marketing: false }),
    );
    const gift = {
      id: "verified-reference",
      amount: 49900,
      currency: "COP" as const,
      frequency: "once",
      cause: "general",
      provider: "wompi" as const,
      status: "APPROVED",
      emailHash: "f".repeat(64),
    };
    trackCompletedDonation({ ...gift, environment: "sandbox" });
    trackCompletedDonation({
      ...gift,
      status: "DECLINED",
      environment: "production",
    });
    trackCompletedDonation({
      ...gift,
      status: "PENDING",
      environment: "production",
    });
    trackCompletedDonation({
      ...gift,
      cancelled: true,
      environment: "production",
    });
    assert.equal(browser.dataLayer.length, 0);
    trackCompletedDonation({ ...gift, environment: "production" });
    trackCompletedDonation({ ...gift, environment: "production" });
    assert.equal(browser.dataLayer.length, 1);
    assert.equal(
      (browser.dataLayer[0] as { event: string }).event,
      "donation_completed",
    );
    assert.equal((browser.dataLayer[0] as { value: number }).value, 49900);
    assert.ok(!JSON.stringify(browser.dataLayer).includes(gift.emailHash));
    trackCompletedDonation({
      ...gift,
      provider: "paypal",
      status: "COMPLETED",
      id: "paypal-verified",
      amount: 3.33,
      currency: "USD",
      environment: "production",
    });
    assert.equal((browser.dataLayer[1] as { value: number }).value, 3.33);
    trackCompletedDonation({
      ...gift,
      id: "invalid-currency",
      currency: "invalid",
      environment: "production",
    });
    assert.equal(browser.dataLayer.length, 2);
    trackEvent("email_click", { email: "private@example.test" } as never);
    assert.ok(
      !JSON.stringify(browser.dataLayer).includes("private@example.test"),
    );
    storage.setItem(
      consentStorageKey,
      JSON.stringify({ analytics: false, marketing: false }),
    );
    assert.equal(trackEvent("donation_started"), false);
    storage.setItem(
      consentStorageKey,
      JSON.stringify({ analytics: true, marketing: false }),
    );
    browser.location.hostname = "fundacion-alma-arcoiris.vercel.app";
    assert.equal(trackEvent("donation_started"), false);
    browser.location.hostname = "fundacionalmaarcoiris.org";
    Object.defineProperty(browser.dataLayer, "push", {
      value: () => {
        throw new Error("tag-error");
      },
    });
    assert.equal(trackEvent("newsletter_signup"), false);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "localStorage");
    Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});

test("head bootstrap denies before GTM and restores only the permissions actually given", () => {
  const all = { analytics: true, marketing: true };
  const none = { analytics: false, marketing: false };
  const analytics = { analytics: true, marketing: false };
  const advertising = { analytics: false, marketing: true };
  for (const [current, previous, expected] of [
    [null, null, none],
    [null, all, none],
    [null, analytics, analytics],
    [none, all, none],
    [analytics, null, analytics],
    [advertising, null, advertising],
    [all, null, all],
    ["invalid", all, none],
  ] as const) {
    const dataLayer: any[] = [];
    const context = {
      window: { dataLayer },
      location: { origin: "https://fundacionalmaarcoiris.org" },
      localStorage: {
        getItem: (key: string) =>
          key === consentStorageKey
            ? current === "invalid"
              ? "{"
              : JSON.stringify(current)
            : JSON.stringify(previous),
      },
    };
    runInNewContext(measurementBootstrap("/es/gracias-donacion"), context);
    const commands = dataLayer.filter((e) => e[0] === "consent");
    assert.equal(dataLayer[0][1], "default");
    assert.deepEqual({ ...commands[0][2] }, consentCommand(none));
    assert.deepEqual({ ...commands.at(-1)[2] }, consentCommand(expected));
    assert.equal(dataLayer.at(-1).event, "gtm.js");
    assert.equal(dataLayer.filter((e) => e[0] === "js").length, 1);
    assert.equal(dataLayer.filter((e) => e.event === "gtm.js").length, 1);
  }
  for (const path of [
    "/es/prueba-real",
    "/en/prueba-wompi",
    "/es/paypal/manage",
    "/en/donation/manage/",
    "/es/estudio/desk",
    "/es/unknown",
  ])
    assert.equal(publicMeasurementPage(path), false);
  for (const path of [
    "/es",
    "/en/donate",
    "/es/donar",
    "/es/proyectos/amazonas",
    "/en/gracias-donacion",
    "/es/gracias-donacion",
  ])
    assert.equal(publicMeasurementPage(path), true);
  assert.equal(measurementPath("/en/gracias-donacion"), "/en/gracias-donacion");
  assert.doesNotMatch(
    measurementBootstrap("/es/</script>/donar"),
    /<\/script>/,
  );
});

test("only approved public status requests with permission get a normalized hash", () => {
  const body = { action: "status", enhancedConversions: true };
  const gift = {
    environment: "production",
    status: "APPROVED",
    cancelled: false,
  };
  const email = " My.Name@GMAIL.COM ";
  const expected = createHash("sha256")
    .update("myname@gmail.com")
    .digest("hex");
  for (const status of ["APPROVED", "COMPLETED"]) {
    assert.deepEqual(
      enhancedConversionFields(body, { ...gift, status }, email, "public"),
      { emailHash: expected },
    );
  }
  for (const overrides of [
    { action: "confirm" },
    { enhancedConversions: false },
    { enhancedConversions: "true" },
    { access: "w1-private" },
    { access: "m1-private" },
  ])
    assert.deepEqual(
      enhancedConversionFields(
        { ...body, ...overrides },
        gift,
        email,
        "public",
      ),
      {},
    );
  for (const overrides of [
    { status: "PENDING" },
    { status: "DECLINED" },
    { environment: "sandbox" },
    { cancelled: true },
  ])
    assert.deepEqual(
      enhancedConversionFields(
        body,
        { ...gift, ...overrides },
        email,
        "public",
      ),
      {},
    );
  assert.deepEqual(enhancedConversionFields(body, gift, email, "review"), {});
  assert.deepEqual(
    enhancedConversionFields(body, gift, "invalid", "public"),
    {},
  );
  assert.deepEqual(
    enhancedConversionFields(body, gift, undefined, "public"),
    {},
  );
  assert.deepEqual(
    enhancedConversionFields(body, gift, "A.B@example.org", "public"),
    { emailHash: createHash("sha256").update("a.b@example.org").digest("hex") },
  );
});

test("the hashed identifier is scoped to one approved Ads event and immediately cleared", () => {
  const dataLayer: any[] = [];
  const location = {
    hostname: "fundacionalmaarcoiris.org",
    origin: "https://fundacionalmaarcoiris.org",
    pathname: "/es/gracias-donacion",
  };
  const choice = { analytics: false, marketing: true };
  Object.assign(globalThis, {
    window: { location, dataLayer },
    localStorage: { getItem: () => JSON.stringify(choice) },
  });
  try {
    const gift = {
      id: "test-ads",
      status: "COMPLETED",
      amount: 10,
      currency: "EUR",
      cause: "general",
      frequency: "monthly",
      provider: "paypal" as const,
      environment: "production",
      emailHash: "a".repeat(64),
    };
    trackCompletedDonation(gift);
    trackCompletedDonation(gift);
    assert.equal(dataLayer.length, 2);
    assert.equal(dataLayer[0].transaction_id, "paypal-test-ads");
    assert.equal(dataLayer[0].marketing_consent, "granted");
    assert.equal(dataLayer[0].analytics_consent, "denied");
    assert.equal(
      dataLayer[0].donation_user_data.sha256_email_address,
      gift.emailHash,
    );
    assert.deepEqual(dataLayer[1], { donation_user_data: null });
    trackCompletedDonation({
      ...gift,
      id: "other",
      emailHash: "raw@example.test",
    });
    assert.equal(dataLayer[2].donation_user_data, undefined);
    assert.ok(!JSON.stringify(dataLayer).includes("raw@example.test"));
    location.pathname = "/es/paypal/manage";
    trackCompletedDonation({ ...gift, id: "management" });
    assert.equal(dataLayer.length, 3);
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "localStorage");
  }
});
