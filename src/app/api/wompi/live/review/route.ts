import { issueWompiReviewCookie, wompiLiveHost } from "@/lib/wompi-live";
import { liveFeatureEnabled } from "@/lib/live-stages";
import { donationEmailSettings } from "@/lib/donation-messages";
import { withLiveWompi } from "@/lib/server/wompi-context";
import {
  requireSameOrigin,
  limited,
  merchantContracts,
  PaymentError,
} from "@/lib/server/payments";
export const maxDuration = 60;
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    requireSameOrigin(request);
    if (!wompiLiveHost(request.headers.get("host"), process.env))
      throw new PaymentError("review_unavailable", 403);
    const text = await request.text();
    if (text.length > 2048) throw new PaymentError("invalid_request", 400);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new PaymentError("invalid_request", 400);
    }
    const cookie = issueWompiReviewCookie(body?.access, process.env);
    if (!cookie) throw new PaymentError("review_unavailable", 403);
    const mail = donationEmailSettings(process.env, "production");
    if (
      !mail ||
      mail.testRecipient !== null ||
      !liveFeatureEnabled(process.env.WOMPI_LIVE_EMAILS_ENABLED) ||
      !liveFeatureEnabled(process.env.WOMPI_LIVE_RECURRING_ENABLED)
    )
      throw new PaymentError("review_unavailable");
    await withLiveWompi(async () => {
      await limited(request, "review");
      await merchantContracts();
    });
    return Response.json(
      { enabled: true },
      { headers: { ...headers, "Set-Cookie": cookie } },
    );
  } catch (e) {
    return Response.json(
      { enabled: false },
      { status: e instanceof PaymentError ? e.status : 503, headers },
    );
  }
}
