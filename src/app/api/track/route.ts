import { RecentIds, capiDecision, sourceUrl } from "@/lib/capi";
import { capiConfigured, sendCapiEvent } from "@/lib/server/meta-capi";
import { publicConfig } from "@/lib/integrations";
import { getSessionUser } from "@/lib/supabase/server";
import { clientIp, readJson, sameOrigin, siteOrigin, userAgent } from "@/lib/server/http";

export const runtime = "nodejs";

const recent = new RecentIds();
const none = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });

/**
 * The server-side twin of a Pixel event (Meta Conversions API). The browser calls this only from track(), only after
 * "Allow marketing cookies". The server checks again and drops the event, silently, when: CAPI isn't configured, the
 * browser sends Global Privacy Control (Sec-GPC: 1), the consent flag is missing, the event or id is malformed, the
 * request is cross-site, or this event id was already sent. It always answers 204 and never says why.
 */
export async function POST(req: Request) {
  if (!capiConfigured() || !sameOrigin(req)) return none();
  const body = await readJson<{ event?: unknown; eventId?: unknown; props?: unknown; consent?: unknown; url?: unknown }>(req, 4 * 1024);
  const decision = capiDecision({ configured: true, gpcHeader: req.headers.get("sec-gpc"), consent: body?.consent, event: body?.event, eventId: body?.eventId });
  if (decision !== "send" || !body) return none();
  // pages that show a shared score carry trade details in their address: never reported (the Pixel never loads there)
  if (typeof body.url === "string" && /^\/share(\/|$|\?)/.test(body.url)) return none();
  const eventId = body.eventId as string;
  if (!recent.first(eventId)) return none();
  const cookies = Object.fromEntries((req.headers.get("cookie") ?? "").split(";").map((c) => c.trim().split("=")).filter((p) => p.length >= 2).map(([k, ...v]) => [k, v.join("=")]));
  const user = publicConfig().accounts && Object.keys(cookies).some((k) => k.startsWith("sb-")) ? await getSessionUser() : null;
  await sendCapiEvent({
    event: body.event as string,
    eventId,
    props: body.props,
    timeMs: Date.now(),
    url: sourceUrl(siteOrigin(req), body.url),
    ip: clientIp(req),
    userAgent: userAgent(req),
    fbp: cookies._fbp ?? null,
    fbc: cookies._fbc ?? null,
    user: user ? { email: user.email ?? null, id: user.id } : null,
  });
  return none();
}
