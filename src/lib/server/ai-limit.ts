import "server-only";
import { createHmac } from "node:crypto";
import { AI_LIMITS, type AiKind } from "@/lib/ai-limits";
import { publicConfig } from "@/lib/integrations";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/supabase/server";
import { clientIp, json } from "./http";

/**
 * Per-user rate limiting for the AI routes, switched on only when accounts (Supabase) are configured. Without them
 * this returns "allowed" and nothing changes. Signed-in members are counted by account (Free or paid limits from the
 * plan the webhook stored); signed-out visitors by a keyed hash of their IP address (the raw IP is never stored).
 * If the limiter itself can't be reached, the request is refused (fail closed: cost protection) and the app falls
 * back to the offline playbook, exactly as it does without an API key.
 */
export async function checkAiLimit(req: Request, kind: AiKind): Promise<Response | null> {
  if (!publicConfig().accounts) return null;
  const admin = getAdminSupabase();
  if (!admin) return null;
  const limits = AI_LIMITS[kind];
  const hasSession = (req.headers.get("cookie") ?? "").includes("sb-");
  const user = hasSession ? await getSessionUser() : null;

  let subject: string;
  let day: number;
  if (user) {
    const { data } = await admin.from("subscriptions").select("plan").eq("user_id", user.id).maybeSingle();
    const paid = data?.plan === "premium" || data?.plan === "elite";
    subject = `u:${user.id}`;
    day = paid ? limits.paid : limits.free;
  } else {
    const pepper = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    subject = `ip:${createHmac("sha256", pepper).update(clientIp(req) ?? "unknown").digest("hex").slice(0, 40)}`;
    day = limits.anonymous;
  }
  const globalLimit = Number(process.env.COACH_GLOBAL_DAILY_LIMIT);
  const { data, error } = await admin.rpc("ai_consume", {
    p_subject: subject,
    p_user_id: user?.id ?? null,
    p_kind: kind,
    p_day_limit: day,
    p_minute_limit: limits.perMinute,
    p_global_limit: Number.isFinite(globalLimit) && globalLimit > 0 ? Math.floor(globalLimit) : null,
  });
  if (error || !data) {
    console.error("[ai-limit] limiter unavailable", error?.message);
    return json({ error: "limiter_unavailable" }, 503);
  }
  const r = data as { allowed: boolean; reason: string | null; retryAfter: number };
  if (r.allowed) return null;
  return json({ error: "rate_limited", reason: r.reason }, 429, { "retry-after": String(Math.max(1, r.retryAfter | 0)) });
}
