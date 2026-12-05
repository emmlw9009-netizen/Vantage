import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { supabasePublicEnv } from "./public-env";

/**
 * A Supabase client for one server request, acting as the signed-in user (publishable key + the user's session
 * cookie), so row level security applies exactly as it does in the browser. Null when accounts are not configured.
 * Create a new one per request; never share it.
 */
export async function getServerSupabase(): Promise<SupabaseClient | null> {
  const env = supabasePublicEnv();
  if (!env) return null;
  const store = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // called from a Server Component render, where cookies are read-only: the middleware refreshes the session
        }
      },
    },
  });
}

/**
 * The signed-in user, verified with Supabase Auth (getUser checks the token with the server, so a forged or expired
 * cookie is never trusted). Null when signed out, when accounts are off, or when Supabase can't be reached.
 */
export async function getSessionUser(sb?: SupabaseClient | null): Promise<User | null> {
  const client = sb ?? (await getServerSupabase());
  if (!client) return null;
  try {
    const { data, error } = await client.auth.getUser();
    return error ? null : data.user;
  } catch {
    return null;
  }
}
