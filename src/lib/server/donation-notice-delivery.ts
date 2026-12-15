import "server-only";
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import {
  validNotice,
  donationEmailSettings,
  deliverDonationEmail,
  type DonationNotice,
} from "../donation-messages";
import { monthlyAuthorizationMinutes } from "../donations";
import { separatePayPalDatabase, type PayPalEnvironment } from "../paypal-live";
import { paypalManagementUrl } from "../paypal-management-link";
import { wompiManagementUrl } from "../wompi-management-link";

export function communicationsDatabase(environment: PayPalEnvironment) {
  const url =
    environment === "production"
      ? process.env.PAYPAL_LIVE_DATABASE_URL
      : process.env.DATABASE_URL;
  if (
    !url ||
    (environment === "production" &&
      (process.env.VERCEL_ENV !== "production" ||
        !separatePayPalDatabase(url, process.env.DATABASE_URL)))
  )
    throw new Error("communications_database_unavailable");
  return neon(url);
}

export async function donationNoticePending(
  key: string,
  environment: PayPalEnvironment,
) {
  const rows = await communicationsDatabase(
    environment,
  )`SELECT needs_review,donor_sent_at,donor_skipped,foundation_sent_at FROM donation_communications WHERE event_key=${key}`;
  const row = rows[0];
  return Boolean(
    row &&
    !row.needs_review &&
    ((!row.donor_sent_at && !row.donor_skipped) || !row.foundation_sent_at),
  );
}

export async function flushDonationNotices(
  eventKey: string | null = null,
  environment: PayPalEnvironment = "sandbox",
) {
  if (!donationEmailSettings(process.env, environment))
    return { configured: false, processed: 0, failed: 0 };
  const sql = communicationsDatabase(environment),
    leaseId = randomUUID();
  // Keep uncertain retries within Resend's 24-hour idempotency retention window.
  // After that interval require manual reconciliation rather than resend blindly.
  await sql`UPDATE donation_communications SET needs_review=true
    WHERE first_attempt_at<now()-interval '23 hours'
    AND ((donor_sent_at IS NULL AND donor_skipped=false)
      OR (foundation_sent_at IS NULL AND COALESCE(payload->>'status','APPROVED') IN ('APPROVED','ABANDONED','CANCELLED')))`;
  const rows =
    await sql`UPDATE donation_communications SET lease_id=${leaseId},lease_until=now()+interval '5 minutes',first_attempt_at=COALESCE(first_attempt_at,now()),attempts=attempts+1
    WHERE event_key IN (SELECT event_key FROM donation_communications WHERE needs_review=false AND (${eventKey}::text IS NULL OR event_key=${eventKey}) AND next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<now())
      AND ((donor_sent_at IS NULL AND donor_skipped=false)
        OR (foundation_sent_at IS NULL AND COALESCE(payload->>'status','APPROVED') IN ('APPROVED','ABANDONED','CANCELLED')))
      ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 5)
    RETURNING event_key,payload,donor_sent_at,donor_skipped,foundation_sent_at`;
  let processed = 0;
  let failed = 0;
  for (const row of rows) {
    const notice = validNotice(row.payload);
    if (!notice || notice.environment !== environment) {
      await sql`UPDATE donation_communications SET needs_review=true WHERE event_key=${row.event_key} AND lease_id=${leaseId}`;
      continue;
    }
    try {
      const status = notice.status ?? "APPROVED";
      const state =
        notice.provider === "wompi"
          ? notice.environment === "production"
            ? status === "CANCELLED"
              ? await sql`SELECT 'CANCELLED' AS status,id,environment,frequency,lang FROM wompi_live.donation_intents
                  WHERE 'WL-' || id::text=${notice.reference} AND environment='production' AND frequency='monthly'
                  AND cancelled_at IS NOT NULL AND subscription_state='cancelled' AND amount*100::bigint=${notice.amountMinor}`
              : await sql`SELECT a.status,d.id,d.environment,d.frequency,d.lang FROM wompi_live.donation_attempts a
                  JOIN wompi_live.donation_intents d ON d.id=a.intent_id
                  WHERE a.reference=${notice.reference} AND a.transaction_id IS NOT NULL AND d.environment='production'
                  AND d.amount*100::bigint=${notice.amountMinor} AND d.frequency=${notice.frequency}`
            : await sql`SELECT CASE WHEN a.status='CREATED' AND a.cycle=0 AND a.transaction_id IS NULL
                AND d.frequency='monthly' AND d.source_state='new' AND d.cancelled_at IS NULL
                AND d.created_at<=now()-(${monthlyAuthorizationMinutes}::int * interval '1 minute')
              THEN 'ABANDONED' ELSE a.status END AS status
              FROM donation_attempts a JOIN donation_intents d ON d.id=a.intent_id
              WHERE a.reference=${notice.reference} AND d.environment='sandbox'`
          : status === "CANCELLED"
            ? await sql`SELECT subscription_state AS status FROM paypal_gifts
                WHERE subscription_id=${notice.reference} AND environment=${environment}
                AND frequency='monthly' AND cancelled_at IS NOT NULL
                AND amount=${notice.amountMinor} AND currency=${notice.currency}`
            : await sql`SELECT p.status,g.id,g.amount,g.currency,g.frequency,g.lang,g.environment
                FROM paypal_payments p JOIN paypal_gifts g ON g.id=p.gift_id
                WHERE p.id=${notice.reference} AND g.environment=${environment}
                AND p.amount=${notice.amountMinor} AND p.currency=${notice.currency}
                AND g.amount=${notice.amountMinor} AND g.currency=${notice.currency}
                AND g.frequency=${notice.frequency}`;
      if (
        state[0]?.status !==
        (notice.provider === "wompi" || status === "CANCELLED"
          ? status
          : "COMPLETED")
      ) {
        await sql`UPDATE donation_communications SET needs_review=true WHERE event_key=${row.event_key} AND lease_id=${leaseId}`;
        continue;
      }
      for (const audience of ["donor", "foundation"] as const) {
        if (
          row[`${audience}_sent_at`] ||
          (audience === "donor" && row.donor_skipped) ||
          (audience === "foundation" &&
            status !== "APPROVED" &&
            status !== "ABANDONED" &&
            status !== "CANCELLED")
        )
          continue;
        let managementUrl: string | null = null;
        if (
          audience === "donor" &&
          (notice.provider === "paypal" ||
            notice.environment === "production") &&
          notice.frequency === "monthly" &&
          status === "APPROVED"
        ) {
          managementUrl = (
            notice.provider === "wompi"
              ? wompiManagementUrl
              : paypalManagementUrl
          )(
            { ...state[0], lang: notice.lang } as {
              id: string;
              environment: PayPalEnvironment;
              frequency: string;
              lang: string;
            },
            notice.provider === "wompi"
              ? process.env.WOMPI_MANAGEMENT_LINK_SECRET
              : process.env.PAYPAL_MANAGEMENT_LINK_SECRET,
          );
          if (!managementUrl)
            throw new Error("donation_management_link_unavailable");
        }
        const result = await deliverDonationEmail(
          notice as DonationNotice,
          audience,
          process.env,
          fetch,
          managementUrl ? { managementUrl } : {},
        );
        if (result.status === "disabled") continue;
        if (result.status === "skipped")
          await sql`UPDATE donation_communications SET donor_skipped=true WHERE event_key=${row.event_key} AND lease_id=${leaseId}`;
        else if (audience === "donor")
          await sql`UPDATE donation_communications SET donor_sent_at=now() WHERE event_key=${row.event_key} AND lease_id=${leaseId}`;
        else
          await sql`UPDATE donation_communications SET foundation_sent_at=now() WHERE event_key=${row.event_key} AND lease_id=${leaseId}`;
      }
      processed++;
    } catch {
      failed++;
      // Avoid retaining provider messages or donor details in logs.
      console.error("donation_email_retry_required");
    } finally {
      await sql`UPDATE donation_communications SET lease_until=NULL,lease_id=NULL,next_attempt_at=now()+interval '15 minutes' WHERE event_key=${row.event_key} AND lease_id=${leaseId}`;
    }
  }
  return { configured: true, processed, failed };
}
