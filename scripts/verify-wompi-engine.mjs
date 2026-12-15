// Integration verification: real isolated database tables, mocked Wompi/Resend.
// Never submits a provider payment. Only generated fixture UUIDs are removed.
import { readFile, stat, unlink, mkdtemp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
import { neon, neonConfig } from "@neondatabase/serverless";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const file = process.argv[2];
if (!/^\/private\/tmp\/alma-wompi-db-[a-f0-9-]+\.json$/.test(file ?? ""))
  throw Error("private_file_required");
let sql, bundleDir;
const fixtures = [];
const originalFetch = globalThis.fetch;
try {
  if (((await stat(file)).mode & 0o077) !== 0)
    throw Error("private_file_required");
  const c = JSON.parse(await readFile(file, "utf8"));
  if (c.project !== "sweet-mud-91428611") throw Error("wrong_project");
  neonConfig.fetchFunction = (url, init) =>
    originalFetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  console.log("verification: database guard");
  sql = neon(c.url);
  const marker =
    await sql`SELECT environment FROM wompi_live.environment WHERE singleton=true`;
  assert.equal(marker[0]?.environment, "production");
  Object.assign(process.env, {
    VERCEL_ENV: "production",
    PAYPAL_LIVE_DATABASE_URL: c.url,
    WOMPI_LIVE_PUBLIC_KEY: "pub_prod_fixture",
    WOMPI_LIVE_PRIVATE_KEY: "prv_prod_fixture",
    WOMPI_LIVE_INTEGRITY_SECRET: "prod_integrity_fixture",
    WOMPI_LIVE_EVENTS_SECRET: "prod_events_fixture",
    WOMPI_MANAGEMENT_LINK_SECRET: "a".repeat(64),
    WOMPI_LIVE_EMAILS_ENABLED: "",
    PAYPAL_LIVE_EMAILS_ENABLED: "",
  });
  bundleDir = await mkdtemp("/private/tmp/alma-wompi-engine-");
  const bundle = bundleDir + "/engine.mjs";
  console.log("verification: compiling the isolated engine");
  await build({
    banner: {
      js: 'import { createRequire as __almaCreateRequire } from "node:module"; const require = __almaCreateRequire(import.meta.url);',
    },
    stdin: {
      contents:
        'export * from "./src/lib/server/payments.ts"; export * from "./src/lib/server/wompi-context.ts"; export * from "./src/lib/server/wompi-monthly.ts";',
      resolveDir: process.cwd(),
    },
    outfile: bundle,
    bundle: true,
    platform: "node",
    format: "esm",
    plugins: [
      {
        name: "verification-stubs",
        setup(b) {
          b.onResolve(
            {
              filter:
                /^(server-only|next\/server|workflow\/api|workflow\/errors|\.\/donation-communications)$/,
            },
            (a) => ({ path: a.path, namespace: "stubs" }),
          );
          b.onLoad({ filter: /.*/, namespace: "stubs" }, (a) => ({
            contents:
              a.path === "./donation-communications"
                ? "export const queueDonationNotice=async()=>undefined;"
                : a.path === "next/server"
                  ? 'export const after=()=>{throw Error("unexpected_background_mail")};'
                  : a.path === "workflow/api"
                    ? 'export const start=()=>{throw Error("unexpected_workflow")};'
                    : a.path === "workflow/errors"
                      ? "export class HookConflictError {static is(){return false;}};"
                      : "",
          }));
        },
      },
    ],
  });
  console.log("verification: starting mocked payment checks");
  const engine = await import(pathToFileURL(bundle).href);
  const token = (id) =>
    "fixture." +
    Buffer.from(
      JSON.stringify({
        contract_id: id,
        file_hash: "fixed",
        permalink: "https://wompi.co/contract.pdf",
      }),
    ).toString("base64url") +
    ".fixture";
  const contracts = {
    presigned_acceptance: {
      acceptance_token: token(1),
      permalink: "https://wompi.co/terms.pdf",
    },
    presigned_personal_data_auth: {
      acceptance_token: token(2),
      permalink: "https://wompi.co/privacy.pdf",
    },
  };
  let charges = 0;
  let sourceId = 7000000000;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "api.resend.com") throw Error("unexpected_email");
    if (url.hostname.endsWith("wompi.co")) {
      if (url.pathname === "/v1/merchants/info")
        return Response.json({ data: contracts });
      if (url.pathname === "/v1/payment_sources") {
        const b = JSON.parse(init.body);
        assert.equal(b.token, "tok_prod_fixture");
        return Response.json({
          data: {
            id: ++sourceId,
            type: "CARD",
            status: "AVAILABLE",
            customer_email: b.customer_email,
          },
        });
      }
      if (url.pathname === "/v1/transactions") {
        const b = JSON.parse(init.body);
        assert.equal(b.currency, "COP");
        assert.equal(b.recurrent, true);
        assert.deepEqual(b.payment_method, { installments: 1 });
        charges++;
        return Response.json({
          data: {
            ...b,
            id: "fixture-" + randomUUID(),
            status: "APPROVED",
            created_at: new Date().toISOString(),
          },
        });
      }
      throw Error("unexpected_provider_request");
    }
    return originalFetch(input, init);
  };
  await engine.withLiveWompi(async () => {
    const make = async (frequency) => {
      const created = await engine.createIntent(
        {
          amount: 3000,
          frequency,
          cause: "general",
          lang: "es",
          email: "fixture@example.test",
          agreeFoundation: true,
        },
        "https://fundacionalmaarcoiris.org",
      );
      fixtures.push(created.id);
      return created;
    };
    const gift = await make("monthly");
    const request = new Request(
      "https://fundacionalmaarcoiris.org/api/wompi/live",
      {
        headers: {
          cookie: engine.cookieHeader(
            gift.id,
            gift.token,
            new Request("https://fundacionalmaarcoiris.org"),
          ),
        },
      },
    );
    await engine.limited(request, "fixture-" + gift.id);
    await engine.finalizeMonthly(request, {
      id: gift.id,
      email: "fixture@example.test",
      paymentToken: "tok_prod_fixture",
      paymentType: "CARD",
      policyToken: gift.acceptance.policy,
      personalToken: gift.acceptance.personal,
      agreeMonthly: true,
      agreePolicy: true,
      agreePersonal: true,
      agreeFoundation: true,
    });
    const status = await engine.intentStatus(request, { id: gift.id });
    assert.equal(status.frequency, "monthly");
    assert.equal(status.status, "APPROVED");
    assert.equal(status.subscriptionState, "active");
    assert.ok(status.nextCharge);
    assert.ok(status.managementUrl.includes(".w1-"));
    await assert.rejects(
      engine.finalizeMonthly(request, { id: gift.id }),
      /consent_required/,
    );
    assert.equal(charges, 1);
    const bearer = status.managementUrl.split("#")[1].split(".")[1];
    const outside = new Request(
      "https://fundacionalmaarcoiris.org/api/wompi/live",
    );
    await assert.rejects(
      engine.intentStatus(outside, {
        id: gift.id,
        access: bearer.slice(0, -1) + (bearer.endsWith("a") ? "b" : "a"),
      }),
      /not_found/,
    );
    const cancelled = await engine.cancelIntent(outside, {
      id: gift.id,
      access: bearer,
    });
    assert.equal(cancelled.cancelled, true);
    assert.equal(
      (await engine.intentStatus(outside, { id: gift.id, access: bearer }))
        .cancelled,
      true,
    );
    assert.equal(
      (await engine.cancelIntent(outside, { id: gift.id, access: bearer }))
        .cancelled,
      true,
    );
    const cancelledRow = (
      await sql`SELECT * FROM wompi_live.donation_intents WHERE id=${gift.id}`
    )[0];
    await engine.charge(cancelledRow, `WL-${gift.id}-0`);
    assert.equal(charges, 1);
    const response = await engine.runWompiMonthly();
    assert.equal((await response.json()).processed, 0);
    assert.equal(charges, 1);
    const once = await make("once");
    const onceReq = new Request(
      "https://fundacionalmaarcoiris.org/api/wompi/live",
      {
        headers: { cookie: engine.cookieHeader(once.id, once.token, outside) },
      },
    );
    assert.equal(
      (await engine.intentStatus(onceReq, { id: once.id })).frequency,
      "once",
    );
    const canonical = {
      id: "fixture-" + randomUUID(),
      reference: `WL-${once.id}-0`,
      amount_in_cents: 299999,
      currency: "COP",
      status: "APPROVED",
    };
    await engine.applyTransaction(canonical);
    assert.equal(
      (await engine.intentStatus(onceReq, { id: once.id })).status,
      "CREATED",
    );
    await engine.applyTransaction({ ...canonical, amount_in_cents: 300000 });
    assert.equal(
      (await engine.intentStatus(onceReq, { id: once.id })).status,
      "APPROVED",
    );
    await assert.rejects(
      engine.cancelIntent(onceReq, { id: once.id }),
      /invalid_frequency/,
    );
  });
  console.log(
    JSON.stringify({
      engineVerified: true,
      providerRequestsMocked: true,
      realCharges: 0,
      monthlyPreserved: true,
      signedManagementVerified: true,
      cancellationIdempotent: true,
      cancelledGiftNotCharged: true,
      amountTamperingRejected: true,
    }),
  );
} finally {
  globalThis.fetch = originalFetch;
  if (sql && fixtures.length) {
    await sql`DELETE FROM wompi_live.donation_attempts WHERE intent_id=ANY(${fixtures}::uuid[])`;
    await sql`DELETE FROM wompi_live.donation_intents WHERE id=ANY(${fixtures}::uuid[])`;
  }
  if (bundleDir) await rm(bundleDir, { recursive: true, force: true });
  await unlink(file).catch(() => {});
}
