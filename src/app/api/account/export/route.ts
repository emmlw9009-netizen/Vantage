import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/server/account";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OWN: [table: string, column: string][] = [
  ["portfolios", "user_id"],
  ["positions", "user_id"],
  ["orders", "user_id"],
  ["trades", "user_id"],
  ["lessons_progress", "user_id"],
  ["missions", "user_id"],
  ["posts", "user_id"],
  ["comments", "user_id"],
  ["likes", "user_id"],
  ["blocks", "blocker_id"],
  ["chat_messages", "user_id"],
  ["consents", "user_id"],
  ["subscriptions", "user_id"],
];

/** Every row, a page of 1000 at a time (the API's own cap). */
async function all(client: SupabaseClient, table: string, column: string, id: string, columns = "*") {
  const rows: unknown[] = [];
  for (let from = 0; from < 100_000; from += 1000) {
    const { data, error } = await client.from(table).select(columns).eq(column, id).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

/**
 * Download everything the account holds, as JSON (the right of access and portability). The member's own rows are
 * read as the member, under row level security; the few server-only rows about them (profile flags, coach usage,
 * reports they filed) are read with the service role and filtered to this member.
 */
export async function GET(req: Request) {
  const r = await requireUser(req);
  if ("response" in r) return r.response;
  const { user, sb } = r;
  const admin = getAdminSupabase();
  try {
    const tables: Record<string, unknown[]> = {};
    for (const [t, c] of OWN) tables[t] = await all(sb, t, c, user.id);
    tables.email_preferences = await all(sb, "email_preferences", "user_id", user.id, "product_updates, unsubscribed_at, created_at, updated_at");
    if (admin) {
      tables.profile = await all(admin, "profiles", "user_id", user.id);
      tables.ai_usage = await all(admin, "ai_usage", "user_id", user.id, "day, kind, request_count, tokens_in, tokens_out");
      tables.reports_filed = await all(admin, "reports", "reporter_id", user.id, "target_type, target_id, reason, status, created_at");
    }
    const out = {
      app: "Vantage",
      exportedAt: new Date().toISOString(),
      note: "Everything your Vantage account holds on our servers. Progress saved only in a browser is exported from Settings in that browser.",
      account: { id: user.id, email: user.email, createdAt: user.created_at, signInProviders: user.app_metadata?.providers ?? [] },
      tables,
    };
    const d = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    return new Response(JSON.stringify(out, null, 2), {
      headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="vantage-account-${d}.json"`, "cache-control": "no-store" },
    });
  } catch (err) {
    console.error("[export] failed", err instanceof Error ? err.message : err);
    return Response.json({ error: "export_failed" }, { status: 500 });
  }
}
