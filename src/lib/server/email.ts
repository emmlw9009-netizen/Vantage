import "server-only";
import { renderEmail, TRANSACTIONAL, type EmailData } from "@/lib/email-templates";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Sends one email through Resend's HTTP API (no SDK needed). Server only; the API key never leaves the server.
 * - Not configured (no RESEND_API_KEY or EMAIL_FROM): nothing is sent and the caller carries on ("skipped").
 * - Each (kind, ref) is sent at most once: the email_log row is claimed first, so a retried webhook never sends a
 *   second receipt. Resend's Idempotency-Key header backs this up for a day.
 * - Non-transactional mail is not sent to anyone who unsubscribed, and carries their one-click unsubscribe link.
 * - A permanent refusal from Resend (bad address) is logged and not retried. A temporary failure (rate limit, outage,
 *   network) releases the claim and throws, so the caller (the Stripe webhook) can answer 500 and be retried.
 */
export type SendResult = "sent" | "skipped" | "duplicate" | "unsubscribed" | "failed";

export function emailConfigured(): boolean {
  return !!process.env.RESEND_API_KEY?.trim() && !!process.env.EMAIL_FROM?.trim();
}

export class TemporaryEmailError extends Error {}

export async function sendEmail(opts: { to: string | null | undefined; userId: string | null; ref: string; data: EmailData; siteUrl: string }): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from || !opts.to) return "skipped";
  const kind = opts.data.kind;
  const admin = getAdminSupabase();
  const site = opts.siteUrl.replace(/\/$/, "");

  let unsubscribeUrl: string | undefined;
  let token: string | undefined;
  if (!TRANSACTIONAL[kind]) {
    if (!admin || !opts.userId) return "skipped";
    const { data: pref } = await admin.from("email_preferences").select("unsubscribe_token, unsubscribed_at").eq("user_id", opts.userId).maybeSingle();
    if (!pref) return "skipped";
    if (pref.unsubscribed_at) return "unsubscribed";
    token = String(pref.unsubscribe_token);
    unsubscribeUrl = `${site}/unsubscribe?token=${encodeURIComponent(token)}`;
  }

  // claim (kind, ref) once
  let logId: string | null = null;
  if (admin) {
    const { data, error } = await admin.from("email_log").insert({ user_id: opts.userId, kind, ref: opts.ref.slice(0, 200), status: "pending" }).select("id").maybeSingle();
    if (error) {
      if (error.code === "23505") return "duplicate";
      throw new TemporaryEmailError(`email_log: ${error.message}`);
    }
    logId = data?.id ?? null;
  }
  const mark = async (status: "sent" | "failed", providerId?: string) => {
    if (admin && logId) await admin.from("email_log").update({ status, provider_id: providerId ?? null }).eq("id", logId);
  };
  const release = async () => {
    if (admin && logId) await admin.from("email_log").delete().eq("id", logId);
  };

  const email = renderEmail(opts.data, { siteUrl: site, unsubscribeUrl });
  const headers: Record<string, string> = {};
  if (token) {
    // mail clients' one-click unsubscribe (RFC 8058) POSTs here; the link in the body opens a page with a button
    headers["List-Unsubscribe"] = `<${site}/api/email/unsubscribe?token=${encodeURIComponent(token)}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": `${kind}-${opts.ref}`.slice(0, 256) },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(process.env.EMAIL_REPLY_TO?.trim() ? { reply_to: process.env.EMAIL_REPLY_TO.trim() } : {}),
        ...(Object.keys(headers).length ? { headers } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    await release();
    throw new TemporaryEmailError(`resend unreachable: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (res.ok) {
    const body = (await res.json().catch(() => null)) as { id?: string } | null;
    await mark("sent", body?.id);
    return "sent";
  }
  if (res.status === 429 || res.status >= 500) {
    await release();
    throw new TemporaryEmailError(`resend ${res.status}`);
  }
  console.error("[email] refused by Resend", res.status, kind);
  await mark("failed");
  return "failed";
}
