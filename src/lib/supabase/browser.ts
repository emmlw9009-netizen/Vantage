"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicEnv } from "./public-env";

let client: SupabaseClient | null | undefined;

/** The browser's Supabase client (publishable key only), or null when accounts are not configured. One per tab. */
export function getBrowserSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const env = supabasePublicEnv();
  client = env ? createBrowserClient(env.url, env.key) : null;
  return client;
}
