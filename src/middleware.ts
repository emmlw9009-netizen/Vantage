import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/** Session refresh for accounts. A pass-through when Supabase isn't configured (see updateSession). */
export function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // everything except static files, images and the brand assets
  matcher: ["/((?!_next/static|_next/image|brand/|favicon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)"],
};
