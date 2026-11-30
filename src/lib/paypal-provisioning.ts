// Fixed operator provisioning. No orders, subscriptions or captures are created.
export type PayPalSetupState = {
  environment: "production";
  application: string;
  plans: Partial<Record<"USD" | "EUR", string>>;
  productId?: string;
  webhookId?: string;
  webhookUrl?: string;
  events?: string[];
  connected?: boolean;
  subscriptionsPermission?: boolean;
  verifiedAt?: string;
  liveCheckoutEnabled?: boolean;
};
const base = "https://api-m.paypal.com";
export const paypalLiveWebhookUrl =
  "https://fundacionalmaarcoiris.org/api/paypal/live/events";
const webhookUrl = paypalLiveWebhookUrl;
const productName = "Fundación Alma Arcoíris — aporte mensual";
export const paypalLiveEventTypes = [
  "CHECKOUT.ORDER.APPROVED",
  "CHECKOUT.ORDER.COMPLETED",
  "PAYMENT.CAPTURE.COMPLETED",
  "PAYMENT.CAPTURE.PENDING",
  "PAYMENT.CAPTURE.DENIED",
  "PAYMENT.CAPTURE.REFUNDED",
  "PAYMENT.CAPTURE.REVERSED",
  "BILLING.SUBSCRIPTION.ACTIVATED",
  "BILLING.SUBSCRIPTION.UPDATED",
  "BILLING.SUBSCRIPTION.CANCELLED",
  "BILLING.SUBSCRIPTION.SUSPENDED",
  "BILLING.SUBSCRIPTION.EXPIRED",
  "BILLING.SUBSCRIPTION.PAYMENT.FAILED",
  "PAYMENT.SALE.COMPLETED",
  "PAYMENT.SALE.REFUNDED",
  "PAYMENT.SALE.REVERSED",
];
const eventTypes = paypalLiveEventTypes;

export function validLiveMonthlyPlan(
  plan: any,
  productId: string,
  currency: "USD" | "EUR",
) {
  const cycles = plan?.billing_cycles;
  const tax = plan?.taxes?.percentage;
  const noTax = tax == null || tax === "null" || /^0(?:\.0{1,2})?$/.test(tax);
  return Boolean(
    plan?.product_id === productId &&
    plan.status === "ACTIVE" &&
    cycles?.length === 1 &&
    cycles[0].frequency?.interval_unit === "MONTH" &&
    cycles[0].frequency.interval_count === 1 &&
    cycles[0].tenure_type === "REGULAR" &&
    cycles[0].total_cycles === 0 &&
    cycles[0].pricing_scheme?.fixed_price?.currency_code === currency &&
    /^1(?:\.0{1,2})?$/.test(cycles[0].pricing_scheme.fixed_price.value) &&
    plan.payment_preferences?.auto_bill_outstanding === false &&
    (!plan.payment_preferences.setup_fee ||
      Number(plan.payment_preferences.setup_fee.value) === 0) &&
    noTax,
  );
}

export async function setupPayPalLive(
  credentials: { clientId: string; secret: string },
  state: PayPalSetupState = {
    environment: "production",
    application: "Alma Arcoiris Web Live",
    plans: {},
  },
  provisionWebhook = false,
  onProgress: (state: PayPalSetupState) => Promise<unknown> = async () => {},
) {
  for (const value of [credentials.clientId, credentials.secret])
    if (!/^[A-Za-z0-9_-]{60,120}$/.test(value))
      throw new Error("invalid_credentials_format");
  const authResponse = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${credentials.clientId}:${credentials.secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(20000),
  });
  const auth = await authResponse.json();
  if (!authResponse.ok || typeof auth.access_token !== "string")
    throw new Error(`paypal_auth_${authResponse.status}`);
  if (!auth.scope?.includes("/subscriptions"))
    throw new Error("paypal_subscriptions_permission_missing");
  async function api(
    path: string,
    body?: Record<string, unknown>,
    requestId?: string,
  ) {
    const response = await fetch(`${base}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${auth.access_token}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
        ...(requestId ? { "PayPal-Request-Id": requestId } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(
        `paypal_${response.status}_${/^[A-Z_]+$/.test(data.name ?? "") ? data.name : "request_failed"}`,
      );
    return data;
  }
  if (state.environment !== "production")
    throw new Error("wrong_result_environment");
  const save = () => onProgress(state);
  state.connected = true;
  state.subscriptionsPermission = true;
  if (!state.productId) {
    const matches = [];
    for (let page = 1; page <= 20; page++) {
      const list = await api(`/v1/catalogs/products?page_size=20&page=${page}`);
      matches.push(
        ...(list.products ?? []).filter((p: any) => p.name === productName),
      );
      if (!(list.links ?? []).some((link: any) => link.rel === "next")) break;
      if (page === 20) throw new Error("product_catalog_pagination_limit");
    }
    if (matches.length > 1)
      throw new Error("ambiguous_existing_monthly_product");
    const product =
      matches[0] ??
      (await api(
        "/v1/catalogs/products",
        {
          name: productName,
          type: "SERVICE",
          home_url: "https://fundacionalmaarcoiris.org/es/donar",
        },
        "alma-live-monthly-product-20261118",
      ));
    if (!/^PROD-[A-Z0-9]{17}$/.test(product.id))
      throw new Error("invalid_product_id");
    state.productId = product.id;
    await save();
  }
  for (const currency of ["USD", "EUR"] as const) {
    if (!state.plans[currency]) {
      const name = `Alma Arcoíris mensual ${currency}`;
      const matches = [];
      for (let page = 1; page <= 20; page++) {
        const list = await api(
          `/v1/billing/plans?product_id=${state.productId}&page_size=20&page=${page}`,
        );
        matches.push(
          ...(list.plans ?? []).filter(
            (p: any) =>
              p.name === name &&
              (!p.product_id || p.product_id === state.productId),
          ),
        );
        if (!(list.links ?? []).some((link: any) => link.rel === "next")) break;
        if (page === 20) throw new Error("plan_catalog_pagination_limit");
      }
      if (matches.length > 1)
        throw new Error("ambiguous_existing_monthly_plan");
      // This is a reusable base. Checkout must override its fixed price with
      // the donor's selected amount and verify that canonical contract.
      const plan =
        matches[0] ??
        (await api(
          "/v1/billing/plans",
          {
            product_id: state.productId,
            name,
            status: "ACTIVE",
            billing_cycles: [
              {
                frequency: { interval_unit: "MONTH", interval_count: 1 },
                tenure_type: "REGULAR",
                sequence: 1,
                total_cycles: 0,
                pricing_scheme: {
                  fixed_price: { currency_code: currency, value: "1.00" },
                },
              },
            ],
            payment_preferences: {
              auto_bill_outstanding: false,
              payment_failure_threshold: 1,
            },
          },
          `alma-live-monthly-${currency}-20261118`,
        ));
      if (!/^P-[A-Z0-9]{10,30}$/.test(plan.id))
        throw new Error("invalid_plan_id");
      state.plans[currency] = plan.id;
      await save();
    }
    const plan = await api(`/v1/billing/plans/${state.plans[currency]}`);
    if (!validLiveMonthlyPlan(plan, state.productId!, currency))
      throw new Error(`invalid_${currency}_monthly_contract`);
  }
  if (provisionWebhook) {
    const list = await api("/v1/notifications/webhooks");
    const matches = (list.webhooks ?? []).filter(
      (hook: any) => hook.url === webhookUrl,
    );
    if (matches.length > 1) throw new Error("ambiguous_webhook");
    const hook =
      matches[0] ??
      (await api("/v1/notifications/webhooks", {
        url: webhookUrl,
        event_types: eventTypes.map((name) => ({ name })),
      }));
    const subscribed = new Set(
      (hook.event_types ?? []).map((event: any) => event.name),
    );
    if (
      hook.url !== webhookUrl ||
      eventTypes.some((event) => !subscribed.has(event))
    )
      throw new Error("invalid_live_webhook_contract");
    state.webhookId = hook.id;
    state.webhookUrl = hook.url;
    state.events = eventTypes;
  }
  state.verifiedAt = new Date().toISOString();
  state.liveCheckoutEnabled = false;
  await save();
  return state;
}
