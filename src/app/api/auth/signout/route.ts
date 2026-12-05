import { publicConfig } from "@/lib/integrations";
import { getServerSupabase } from "@/lib/supabase/server";
import { forbiddenOrigin, json, notConfigured, sameOrigin } from "@/lib/server/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!publicConfig().accounts) return notConfigured("accounts");
  if (!sameOrigin(req)) return forbiddenOrigin();
  const sb = await getServerSupabase();
  await sb?.auth.signOut().catch(() => {});
  return json({ ok: true });
}
