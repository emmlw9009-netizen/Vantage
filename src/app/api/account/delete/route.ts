import { createHmac } from "node:crypto";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { cancelAllNow, paymentsReady } from "@/lib/server/billing";
import { requireUser } from "@/lib/server/account";
import { json, notConfigured, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * Delete the account and everything in it. Order matters:
 *   1. any Stripe subscription is cancelled first; if that fails, nothing is deleted (never leave someone billed for
 *      an account that no longer exists);
 *   2. the auth user is deleted, which cascades to every table (posts and comments are deleted, not anonymised);
 *   3. a deletion record keeps only a keyed hash of the id and the date, as proof the request was honoured.
 * Progress saved in this browser is separate: Settings → Delete all my data clears it.
 */
export async function POST(req: Request) {
  const r = await requireUser(req, { write: true });
  if ("response" in r) return r.response;
  const body = await readJson<{ confirm?: unknown }>(req, 1024);
  if (body?.confirm !== "DELETE") return json({ error: "confirm_required" }, 400);
  const admin = getAdminSupabase();
  if (!admin) return notConfigured("accounts");

  let had = false;
  if (paymentsReady()) {
    try {
      had = (await cancelAllNow(r.user.id)).had;
    } catch (err) {
      console.error("[delete] could not cancel billing", err instanceof Error ? err.message : err);
      return json({ error: "billing_cancel_failed", message: "We couldn't cancel your subscription, so nothing was deleted. Please try again, or cancel in Manage billing first." }, 502);
    }
  }
  const { error } = await admin.auth.admin.deleteUser(r.user.id);
  if (error) {
    console.error("[delete] failed", error.message);
    return json({ error: "delete_failed", message: "We couldn't delete the account. Please try again." }, 500);
  }
  const hash = createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").update(r.user.id).digest("hex");
  const { error: logErr } = await admin.from("deletion_log").insert({ subject_hash: hash, had_subscription: had });
  if (logErr) console.error("[delete] deletion log", logErr.message);
  await r.sb.auth.signOut({ scope: "local" }).catch(() => {});
  return json({ ok: true });
}
