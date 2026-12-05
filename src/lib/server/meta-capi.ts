import "server-only";
import { buildCapiEvent, type CapiUser } from "@/lib/capi";

/** Sends one event to the Meta Conversions API. Server only: the access token never reaches the browser. */
export function capiConfigured(): boolean {
  return /^\d{5,20}$/.test(process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "") && !!process.env.META_CAPI_ACCESS_TOKEN?.trim();
}

export async function sendCapiEvent(input: Parameters<typeof buildCapiEvent>[0] & { user?: CapiUser | null }): Promise<boolean> {
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!pixel || !token) return false;
  const version = /^v\d{2}\.\d$/.test(process.env.META_GRAPH_API_VERSION ?? "") ? process.env.META_GRAPH_API_VERSION : "v23.0";
  const test = process.env.META_CAPI_TEST_EVENT_CODE?.trim();
  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(pixel)}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data: [buildCapiEvent(input)], access_token: token, ...(test ? { test_event_code: test } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("[capi] Meta refused the event", res.status);
    return res.ok;
  } catch (err) {
    console.error("[capi] Meta unreachable", err instanceof Error ? err.message : err);
    return false;
  }
}
