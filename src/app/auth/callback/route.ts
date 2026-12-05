import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { LEGAL } from "@/lib/legal";
import { publicConfig } from "@/lib/integrations";
import { getServerSupabase } from "@/lib/supabase/server";
import { TERMS_CHECKBOX_TEXT, latestTermsConsent, recordConsent } from "@/lib/server/account";
import { safeNext, siteOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

const OTP_TYPES = new Set<EmailOtpType>(["signup", "magiclink", "email", "recovery", "invite", "email_change"]);

/**
 * Where sign-in links and Google send people back. Exchanges the one-time code for a session, records the consent
 * the person gave on our sign-up form if it came with the link, then goes to the welcome step (consent check and the
 * optional import of this browser's progress).
 */
export async function GET(req: Request) {
  const origin = siteOrigin(req);
  if (!publicConfig().accounts) return NextResponse.redirect(`${origin}/signin`);
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get("next"));
  const sb = await getServerSupabase();
  if (!sb) return NextResponse.redirect(`${origin}/signin`);

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  let userId: string | null = null;
  try {
    if (code) {
      const { data, error } = await sb.auth.exchangeCodeForSession(code);
      if (!error) userId = data.user?.id ?? null;
    } else if (tokenHash && type && OTP_TYPES.has(type)) {
      const { data, error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) userId = data.user?.id ?? null;
    }
  } catch {
    userId = null;
  }
  if (!userId) return NextResponse.redirect(`${origin}/signin?error=link`);

  if (url.searchParams.get("consent") === LEGAL.termsVersion) {
    const latest = await latestTermsConsent(sb, userId);
    if (latest?.version !== LEGAL.termsVersion) await recordConsent(req, userId, "terms", { method: "sign_in_link_signup", text: TERMS_CHECKBOX_TEXT }, sb);
  }
  return NextResponse.redirect(`${origin}/welcome?next=${encodeURIComponent(next)}`);
}
