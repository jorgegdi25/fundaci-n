import { withLiveWompi } from "@/lib/server/wompi-context";
import { wompiEvent } from "@/lib/server/wompi-events";
export async function POST(request: Request) {
  try {
    return await withLiveWompi(() => wompiEvent(request));
  } catch {
    return new Response("Retry later", { status: 503 });
  }
}
