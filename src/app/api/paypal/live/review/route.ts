import { paypalLiveAccountHost } from "@/lib/paypal-live";
import { issuePayPalReviewCookie } from "@/lib/paypal-live-review";
import { donationEmailSettings } from "@/lib/donation-messages";
import { livePayPal } from "@/lib/server/paypal";
import { PaymentError, requireSameOrigin } from "@/lib/server/payments";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    requireSameOrigin(request);
    if (!paypalLiveAccountHost(request.headers.get("host"), process.env))
      throw new PaymentError("review_unavailable", 403);
    const text = await request.text();
    if (text.length > 2048) throw new PaymentError("invalid_request", 400);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new PaymentError("invalid_request", 400);
    }
    const cookie = issuePayPalReviewCookie(body?.access, process.env);
    if (!cookie) throw new PaymentError("review_unavailable", 403);
    const mail = donationEmailSettings(process.env, "production");
    if (!mail || mail.testRecipient !== null)
      throw new PaymentError("review_unavailable", 503);
    await livePayPal.limited(request, "review");
    await livePayPal.reviewReady();
    return Response.json(
      { enabled: true },
      { headers: { ...headers, "Set-Cookie": cookie } },
    );
  } catch (error) {
    return Response.json(
      { enabled: false },
      {
        status: error instanceof PaymentError ? error.status : 503,
        headers,
      },
    );
  }
}
