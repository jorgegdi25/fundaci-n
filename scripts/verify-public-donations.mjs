// Public release checks without cookies, invitations, payer data or real payments.
import assert from "node:assert/strict";
const base = "https://fundacionalmaarcoiris.org";
const checks = {};
for (const path of ["/api/donations", "/api/wompi/live", "/api/paypal/live"]) {
  const response = await fetch(base + path, {
    signal: AbortSignal.timeout(25000),
  });
  assert.equal(response.status, 200, path);
  const data = await response.json();
  assert.equal(data.configured, true, path);
  assert.equal(data.environment, "production", path);
  if (path === "/api/donations") assert.equal(data.mode, "live");
  checks[path] = {
    status: response.status,
    configured: data.configured,
    environment: data.environment,
    ...(data.mode ? { mode: data.mode } : {}),
  };
}
// Invalid input must reach validation (400), never an invitation gate (403).
for (const path of ["/api/wompi/live", "/api/paypal/live"]) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({
      action: "create",
      amount: 0,
      frequency: "monthly",
      lang: "es",
      cause: "general",
    }),
    signal: AbortSignal.timeout(25000),
  });
  assert.equal(response.status, 400, path);
  checks[path].invalidPaymentRejected = true;
}
for (const path of ["/api/wompi/live/events", "/api/paypal/live/events"]) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(25000),
  });
  assert.equal(response.status, 401, path);
  checks[path] = { unsignedRejected: true };
}
const job = await fetch(base + "/api/wompi/live/monthly", {
  signal: AbortSignal.timeout(20000),
});
assert.equal(job.status, 401);
console.log(
  JSON.stringify({
    publicReleaseVerified: true,
    cookiesUsed: false,
    realPaymentsCreated: 0,
    monthlyJobRequiresAuthentication: true,
    checks,
  }),
);
