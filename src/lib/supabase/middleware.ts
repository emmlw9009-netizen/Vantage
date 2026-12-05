import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "./public-env";

/**
 * Keeps the Supabase session cookie fresh on every request (the pattern from Supabase's Next.js guide).
 * Does nothing at all, with no network call, when accounts are not configured or the visitor has no Supabase cookie,
 * so signed-out visitors and keyless deployments behave exactly as before.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const env = supabasePublicEnv();
  if (!env || !request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  try {
    // getUser() validates the session with Supabase Auth and refreshes it if needed. Nothing may run between
    // creating the client and this call (Supabase's guidance), or sessions can be dropped at random.
    await supabase.auth.getUser();
  } catch {
    // Supabase unreachable (paused project, outage): serve the page; routes that need the user check again
  }
  return response;
}
