import { looksSecret } from "@/lib/integrations-catalog";

/**
 * The two public Supabase settings. NEXT_PUBLIC_ values are copied into the browser bundle when the site is built, so
 * these literal reads are the build-time values (change them, then redeploy). Accounts are on only when both are set,
 * the URL looks right, and the key is really the publishable one: a secret key pasted here is refused, never used.
 */
const BUILT_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const BUILT_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export interface SupabasePublicEnv {
  url: string;
  key: string;
}

export function validSupabaseUrl(url: string): boolean {
  return /^https:\/\/[A-Za-z0-9.-]+(:\d+)?\/?$/.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url);
}

export function supabasePublicEnv(url = BUILT_URL, key = BUILT_KEY): SupabasePublicEnv | null {
  if (!url || !key || !validSupabaseUrl(url) || looksSecret(key)) return null;
  return { url: url.replace(/\/$/, ""), key };
}

/** The values this build was made with (for the Integrations panel's "redeploy needed" check). */
export const BUILT_PUBLIC = {
  NEXT_PUBLIC_SUPABASE_URL: BUILT_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: BUILT_KEY,
  NEXT_PUBLIC_AUTH_GOOGLE: process.env.NEXT_PUBLIC_AUTH_GOOGLE ?? "",
  NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "",
} as const;
