import { LEGAL } from "@/lib/legal";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { TERMS_CHECKBOX_TEXT, latestTermsConsent, recordConsent, requireUser } from "@/lib/server/account";
import { json, readJson, siteOrigin } from "@/lib/server/http";
import { sendEmail } from "@/lib/server/email";

export const runtime = "nodejs";

/**
 * Records the member's agreement to the current Terms and Privacy Policy and the 18+ confirmation, server-side
 * (append-only table, database clock). The first time an account agrees, the welcome email goes out (if email is on).
 */
export async function POST(req: Request) {
  const r = await requireUser(req, { write: true });
  if ("response" in r) return r.response;
  const body = await readJson<{ accepted?: unknown; termsVersion?: unknown }>(req, 4 * 1024);
  if (body?.accepted !== true || body?.termsVersion !== LEGAL.termsVersion) return json({ error: "consent_required" }, 400);
  const before = await latestTermsConsent(r.sb, r.user.id);
  if (before?.version === LEGAL.termsVersion) return json({ ok: true, version: LEGAL.termsVersion, at: before.at });
  const rec = await recordConsent(req, r.user.id, "terms", { method: "welcome_step", text: TERMS_CHECKBOX_TEXT }, r.sb);
  if (!rec) return json({ error: "not_recorded" }, 500);
  if (!before) {
    try {
      const { data } = (await getAdminSupabase()?.from("profiles").select("display_name").eq("user_id", r.user.id).maybeSingle()) ?? { data: null };
      await sendEmail({ to: r.user.email, userId: r.user.id, ref: r.user.id, siteUrl: siteOrigin(req), data: { kind: "welcome", displayName: data?.display_name === "Trader" ? null : data?.display_name } });
    } catch (err) {
      console.error("[account] welcome email", err instanceof Error ? err.message : err);
    }
  }
  return json({ ok: true, version: LEGAL.termsVersion });
}
