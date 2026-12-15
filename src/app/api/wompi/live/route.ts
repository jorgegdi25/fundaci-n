import { wompiLiveCheckoutAllowed, wompiLiveHost } from "@/lib/wompi-live";
import { withLiveWompi } from "@/lib/server/wompi-context";
import {
  requireSameOrigin,
  limited,
  createIntent,
  cookieHeader,
  finalizeMonthly,
  intentStatus,
  cancelIntent,
  PaymentError,
} from "@/lib/server/payments";

export const maxDuration = 60;

export async function GET(request: Request) {
  return Response.json(
    {
      configured: wompiLiveCheckoutAllowed(request, process.env),
      environment: "production",
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    requireSameOrigin(request);
    if (!wompiLiveHost(request.headers.get("host"), process.env))
      throw new PaymentError("not_available", 403);
    const text = await request.text();
    if (text.length > 16000) throw new PaymentError("invalid_request", 400);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new PaymentError("invalid_request", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new PaymentError("invalid_request", 400);
    const action = body.action ?? "create";
    if (!["create", "authorize", "status", "cancel"].includes(action))
      throw new PaymentError("invalid_request", 400);
    // Personal status/cancellation links remain usable after the invitation expires.
    if (
      ["create", "authorize"].includes(action) &&
      !wompiLiveCheckoutAllowed(request, process.env)
    )
      throw new PaymentError("review_required", 403);
    return await withLiveWompi(async () => {
      await limited(request, action, action === "status" ? 120 : 15);
      if (action === "create") {
        const { reference: _reference, ...intent } = await createIntent(
          body,
          request.headers.get("origin")!,
        );
        return Response.json(intent, {
          headers: {
            ...headers,
            "Set-Cookie": cookieHeader(intent.id, intent.token, request),
          },
        });
      }
      const result =
        action === "authorize"
          ? await finalizeMonthly(request, body)
          : action === "status"
            ? await intentStatus(request, body)
            : await cancelIntent(request, body);
      return Response.json(result, { headers });
    });
  } catch (e) {
    if (!(e instanceof PaymentError))
      console.error("wompi_live_request_failed");
    return Response.json(
      { error: e instanceof PaymentError ? e.code : "payments_unavailable" },
      { status: e instanceof PaymentError ? e.status : 503, headers },
    );
  }
}
