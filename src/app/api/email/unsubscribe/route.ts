import { getAdminSupabase } from "@/lib/supabase/admin";
import { siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Unsubscribe from non-transactional email. POST only, so link scanners that open every URL in an email can't
 * unsubscribe anyone by accident. Two callers: the button on /unsubscribe (a form post) and mail apps' one-click
 * unsubscribe (RFC 8058, "List-Unsubscribe=One-Click"). Works without signing in, as CAN-SPAM requires.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const fromQuery = url.searchParams.get("token") ?? "";
  const ct = req.headers.get("content-type") ?? "";
  let token = fromQuery;
  if (!token && ct.includes("application/x-www-form-urlencoded")) {
    const form = new URLSearchParams((await req.text()).slice(0, 2000));
    token = form.get("token") ?? "";
  }
  const admin = getAdminSupabase();
  let ok = false;
  if (admin && TOKEN.test(token)) {
    const { error } = await admin.from("email_preferences").update({ product_updates: false, unsubscribed_at: new Date().toISOString() }).eq("unsubscribe_token", token);
    ok = !error;
  }
  // the page's form goes back to the page with the result; a mail app's one-click request just needs a 2xx
  if (!fromQuery && ct.includes("application/x-www-form-urlencoded")) {
    return Response.redirect(`${siteOrigin(req)}/unsubscribe?${ok ? "done=1" : "error=1"}`, 303);
  }
  return new Response(ok ? "Unsubscribed." : "Unsubscribe link not recognised.", { status: ok ? 200 : 400, headers: { "content-type": "text/plain; charset=utf-8" } });
}

/** A plain visit shows the page with the button instead of changing anything. */
export function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  return Response.redirect(`${siteOrigin(req)}/unsubscribe${TOKEN.test(token) ? `?token=${token}` : ""}`, 303);
}
