import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { BRAND } from "@/lib/brand";
import { LEGAL } from "@/lib/legal";
import { publicConfig } from "@/lib/integrations";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase, getSessionUser } from "@/lib/supabase/server";
import { clientIp, forbiddenOrigin, json, notConfigured, sameOrigin, userAgent } from "./http";

/** Shared steps for the account routes. Server only. */

/** Accounts configured, same-origin (for writes) and a verified signed-in user — or the response to send instead. */
export async function requireUser(req: Request, opts: { write?: boolean } = {}): Promise<{ user: User; sb: SupabaseClient } | { response: Response }> {
  if (!publicConfig().accounts) return { response: notConfigured("accounts") };
  if (opts.write && !sameOrigin(req)) return { response: forbiddenOrigin() };
  const sb = await getServerSupabase();
  const user = await getSessionUser(sb);
  if (!sb || !user) return { response: json({ error: "signed_out" }, 401) };
  return { user, sb };
}

export interface ConsentRecord {
  version: string;
  at: string;
}

/** The member's latest terms consent, from the database (their own row, read under RLS). */
export async function latestTermsConsent(sb: SupabaseClient, userId: string): Promise<ConsentRecord | null> {
  const { data } = await sb.from("consents").select("terms_version, accepted_at").eq("user_id", userId).eq("kind", "terms").order("accepted_at", { ascending: false }).limit(1).maybeSingle();
  return data ? { version: data.terms_version, at: data.accepted_at } : null;
}

/**
 * Records consent server-side, with the database's own clock (a trigger sets accepted_at), the IP address and the
 * browser, so the record is evidence and not just the browser's word. Written as the member under RLS when there is a
 * session; with the service role only right after sign-up, before the member has a session.
 */
export async function recordConsent(
  req: Request,
  userId: string,
  kind: "terms" | "auto_renewal" | "marketing_email",
  details: Record<string, unknown>,
  sb?: SupabaseClient | null,
): Promise<{ id: string } | null> {
  const client = sb ?? getAdminSupabase();
  if (!client) return null;
  const row = {
    user_id: userId,
    kind,
    terms_version: LEGAL.termsVersion,
    privacy_version: LEGAL.termsVersion,
    age_confirmed_18: kind === "terms",
    details: { ...details, minimum_age: LEGAL.minimumAge },
    ip: clientIp(req),
    user_agent: userAgent(req),
  };
  // the browser role may insert its own consent but never read others'; a returning id needs the select policy (own)
  const { data, error } = await client.from("consents").insert(row).select("id").single();
  if (error) {
    console.error("[account] consent not recorded", error.message);
    return null;
  }
  return { id: data.id };
}

/** Exact wording the member agreed to, stored with the record (legal report section 2.5: keep the text shown). */
export const TERMS_CHECKBOX_TEXT = `I’m ${LEGAL.minimumAge} or older and I agree to the Terms of Service and Privacy Policy. I understand ${BRAND.name} is an educational simulator, not investment advice.`;
