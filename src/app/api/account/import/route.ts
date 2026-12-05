import { LEGAL } from "@/lib/legal";
import { buildImport } from "@/lib/account-import";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { latestTermsConsent, requireUser } from "@/lib/server/account";
import { json, notConfigured, readJson } from "@/lib/server/http";

export const runtime = "nodejs";

/**
 * "Import my progress": the browser sends its saved state once, after the member chose to. The server validates and
 * recomputes it (src/lib/account-import.ts) and writes it in one transaction with public.import_local_state, which is
 * idempotent: a retry, a double click or a second device gets "already_imported" and writes nothing.
 */
export async function POST(req: Request) {
  const r = await requireUser(req, { write: true });
  if ("response" in r) return r.response;
  const consent = await latestTermsConsent(r.sb, r.user.id);
  if (consent?.version !== LEGAL.termsVersion) return json({ error: "consent_required" }, 409);
  const body = await readJson<{ state?: unknown }>(req, 3 * 1024 * 1024);
  const built = body ? buildImport(body.state) : null;
  if (!built) return json({ error: "bad_payload" }, 400);
  const admin = getAdminSupabase();
  if (!admin) return notConfigured("accounts");
  const { data, error } = await admin.rpc("import_local_state", { p_user_id: r.user.id, p_payload: built.payload });
  if (error) {
    console.error("[import] failed", error.code, error.message);
    return json({ error: "import_failed" }, 500);
  }
  return json({ ...(data as Record<string, unknown>), summary: built.summary });
}
