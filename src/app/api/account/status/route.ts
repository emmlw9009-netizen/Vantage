import { LEGAL } from "@/lib/legal";
import { isOwnerEmail, publicConfig } from "@/lib/integrations";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase, getSessionUser } from "@/lib/supabase/server";
import { latestTermsConsent } from "@/lib/server/account";
import { json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * What the browser needs to know about the signed-in member: consent on record, whether this account already holds
 * imported progress, and the plan the payment server set. The browser calls this only when accounts are configured.
 */
export async function GET() {
  const cfg = publicConfig();
  if (!cfg.accounts) return json({ accounts: false, signedIn: false });
  const sb = await getServerSupabase();
  const user = await getSessionUser(sb);
  if (!sb || !user) return json({ accounts: true, signedIn: false, payments: cfg.payments });
  const admin = getAdminSupabase();
  const [consent, sub, profile] = await Promise.all([
    latestTermsConsent(sb, user.id),
    sb.from("subscriptions").select("plan, status, cancel_at_period_end, current_period_end").eq("user_id", user.id).maybeSingle(),
    admin?.from("profiles").select("display_name, migrated_at").eq("user_id", user.id).maybeSingle(),
  ]);
  const plan = sub.data?.plan === "premium" || sub.data?.plan === "elite" ? sub.data.plan : "free";
  return json({
    accounts: true,
    signedIn: true,
    payments: cfg.payments,
    email: user.email ?? null,
    displayName: profile?.data?.display_name ?? null,
    consent: consent ? { version: consent.version, at: consent.at, current: consent.version === LEGAL.termsVersion } : null,
    importedAt: profile?.data?.migrated_at ?? null,
    plan,
    subscription: sub.data ? { status: sub.data.status, cancelAtPeriodEnd: !!sub.data.cancel_at_period_end, currentPeriodEnd: sub.data.current_period_end } : null,
    owner: isOwnerEmail(user.email),
  });
}
