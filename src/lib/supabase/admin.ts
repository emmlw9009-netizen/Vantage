import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "./public-env";

/**
 * The service-role client. It BYPASSES row level security, so it lives only in server code (this file imports
 * "server-only": a browser import fails the build) and its key is never a NEXT_PUBLIC_ variable. Use it only for
 * what the browser must not do itself: consent records with the server's evidence, the import function, the plan
 * written by the Stripe webhook, rate-limit counters, account deletion. Null when not configured.
 */
let admin: SupabaseClient | null | undefined;

export function getAdminSupabase(): SupabaseClient | null {
  if (admin !== undefined) return admin;
  const env = supabasePublicEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  admin = env && key ? createClient(env.url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }) : null;
  return admin;
}
