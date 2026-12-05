import { LEGAL } from "@/lib/legal";
import { publicConfig } from "@/lib/integrations";
import { getServerSupabase } from "@/lib/supabase/server";
import { TERMS_CHECKBOX_TEXT, recordConsent } from "@/lib/server/account";
import { cleanEmail, forbiddenOrigin, json, notConfigured, readJson, safeNext, sameOrigin, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Create an account with email and password. The unticked 18+ and Terms checkbox is required, and its acceptance is
 * recorded on the server straight away (with the server's clock, IP and browser). The reply never says whether an
 * email was already registered.
 */
export async function POST(req: Request) {
  if (!publicConfig().accounts) return notConfigured("accounts");
  if (!sameOrigin(req)) return forbiddenOrigin();
  const body = await readJson<{ email?: unknown; password?: unknown; consent?: unknown; termsVersion?: unknown; next?: unknown }>(req, 8 * 1024);
  const email = cleanEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email) return json({ error: "bad_email", message: "Enter a valid email address." }, 400);
  if (password.length < 10 || password.length > 128) return json({ error: "weak_password", message: "Use a password of at least 10 characters." }, 400);
  if (body?.consent !== true || body?.termsVersion !== LEGAL.termsVersion) return json({ error: "consent_required", message: "Please confirm you are 18 or older and agree to the Terms and Privacy Policy." }, 400);
  const sb = await getServerSupabase();
  if (!sb) return notConfigured("accounts");
  const next = safeNext(typeof body?.next === "string" ? body.next : null);
  const redirect = `${siteOrigin(req)}/auth/callback?next=${encodeURIComponent(next)}`;
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
  if (error) {
    // Supabase's own wording is fine to show for password rules; anything else gets one plain sentence
    const weak = /password/i.test(error.message);
    return json({ error: "signup_failed", message: weak ? error.message : "We couldn't create the account. Please try again." }, 400);
  }
  // A new account (an existing email comes back with no identities and is not recorded): record the clickwrap now.
  if (data.user && (data.user.identities?.length ?? 0) > 0) {
    await recordConsent(req, data.user.id, "terms", { method: "email_password_signup", text: TERMS_CHECKBOX_TEXT });
  }
  return json({ ok: true, signedIn: !!data.session, checkEmail: !data.session });
}
