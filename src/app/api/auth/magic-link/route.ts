import { LEGAL } from "@/lib/legal";
import { publicConfig } from "@/lib/integrations";
import { getServerSupabase } from "@/lib/supabase/server";
import { cleanEmail, forbiddenOrigin, json, notConfigured, readJson, safeNext, sameOrigin, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Email a one-time sign-in link. "Sign in" never creates an account. "Create account" does, and only with the
 * consent checkbox ticked; that acceptance travels in the link and is recorded on the server when the link is opened
 * (and if it somehow isn't, the welcome step asks again before anything is stored).
 */
export async function POST(req: Request) {
  if (!publicConfig().accounts) return notConfigured("accounts");
  if (!sameOrigin(req)) return forbiddenOrigin();
  const body = await readJson<{ email?: unknown; create?: unknown; consent?: unknown; termsVersion?: unknown; next?: unknown }>(req, 8 * 1024);
  const email = cleanEmail(body?.email);
  if (!email) return json({ error: "bad_email", message: "Enter a valid email address." }, 400);
  const create = body?.create === true;
  if (create && (body?.consent !== true || body?.termsVersion !== LEGAL.termsVersion)) {
    return json({ error: "consent_required", message: "Please confirm you are 18 or older and agree to the Terms and Privacy Policy." }, 400);
  }
  const sb = await getServerSupabase();
  if (!sb) return notConfigured("accounts");
  const next = safeNext(typeof body?.next === "string" ? body.next : null);
  const params = new URLSearchParams({ next });
  if (create) params.set("consent", LEGAL.termsVersion);
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: create, emailRedirectTo: `${siteOrigin(req)}/auth/callback?${params}` } });
  // same answer whether or not the address has an account (no account enumeration)
  if (error && !/signups not allowed|user not found/i.test(error.message)) {
    if (/rate limit|too many/i.test(error.message)) return json({ error: "rate_limited", message: "Too many emails. Please wait a minute and try again." }, 429);
    return json({ error: "send_failed", message: "We couldn't send the email. Please try again." }, 502);
  }
  return json({ ok: true });
}
