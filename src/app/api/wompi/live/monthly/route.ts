import { secureEqual } from "@/lib/wompi-security";
import { liveFeatureEnabled } from "@/lib/live-stages";
import { withLiveWompi } from "@/lib/server/wompi-context";
import { runWompiMonthly } from "@/lib/server/wompi-monthly";
import { flushDonationNotices } from "@/lib/server/donation-notice-delivery";
export const maxDuration = 300;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    !secureEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)
  )
    return new Response("Unauthorized", { status: 401 });
  if (!liveFeatureEnabled(process.env.WOMPI_LIVE_RECURRING_ENABLED))
    return Response.json({ enabled: false, processed: 0 });
  try {
    return await withLiveWompi(async () => {
      const result = await runWompiMonthly();
      await flushDonationNotices(null, "production");
      return result;
    });
  } catch {
    console.error("wompi_live_monthly_job_failed");
    return new Response("Retry later", { status: 503 });
  }
}
