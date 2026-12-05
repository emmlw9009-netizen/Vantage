import { publicConfig } from "@/lib/integrations";
import { getServerSupabase } from "@/lib/supabase/server";
import { cleanEmail, forbiddenOrigin, json, notConfigured, readJson, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

/** Sign in with email and password. The session lives in an HttpOnly-capable cookie set by @supabase/ssr. */
export async function POST(req: Request) {
  if (!publicConfig().accounts) return notConfigured("accounts");
  if (!sameOrigin(req)) return forbiddenOrigin();
  const body = await readJson<{ email?: unknown; password?: unknown }>(req, 8 * 1024);
  const email = cleanEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return json({ error: "invalid_credentials", message: "Enter your email and password." }, 400);
  const sb = await getServerSupabase();
  if (!sb) return notConfigured("accounts");
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    const unconfirmed = /confirm/i.test(error.message);
    return json({ error: "invalid_credentials", message: unconfirmed ? "Please confirm your email first: open the link we sent you." : "That email and password don't match." }, 401);
  }
  return json({ ok: true });
}
