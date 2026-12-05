import { LEGAL } from "@/lib/legal";
import { publicConfig } from "@/lib/integrations";
import { getServerSupabase } from "@/lib/supabase/server";
import { json, notConfigured, safeNext, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/** Start "Continue with Google" (PKCE: the verifier is kept in a cookie by @supabase/ssr, the code comes back to /auth/callback). */
export async function GET(req: Request) {
  const cfg = publicConfig();
  if (!cfg.accounts || !cfg.googleSignIn) return notConfigured("google");
  const url = new URL(req.url);
  const sb = await getServerSupabase();
  if (!sb) return notConfigured("accounts");
  const params = new URLSearchParams({ next: safeNext(url.searchParams.get("next")) });
  // creating an account through Google needs the consent box ticked on our page first
  if (url.searchParams.get("consent") === LEGAL.termsVersion) params.set("consent", LEGAL.termsVersion);
  const { data, error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${siteOrigin(req)}/auth/callback?${params}`, skipBrowserRedirect: true } });
  if (error || !data.url) return json({ error: "oauth_failed" }, 502);
  return Response.redirect(data.url, 302);
}
