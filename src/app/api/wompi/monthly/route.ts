import { secureEqual } from "@/lib/wompi-security";
import { runWompiMonthly } from "@/lib/server/wompi-monthly";
export const maxDuration = 300;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    !secureEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)
  )
    return new Response("Unauthorized", { status: 401 });
  try {
    return await runWompiMonthly();
  } catch {
    console.error("wompi_monthly_job_failed");
    return new Response("Retry later", { status: 503 });
  }
}
