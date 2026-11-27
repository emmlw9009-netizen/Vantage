"use client";

import { useEffect } from "react";
import { useApp } from "@/store/app";

/**
 * Stores ?ref=<code> once in the profile (referredBy) of a visitor who has not onboarded yet. Renders nothing.
 * No rewards yet, and nothing is sent anywhere: the code stays in this browser.
 * The parameter is then removed from the address bar, so the invite code never travels on in a copied link or a
 * page-view URL (for example to the Meta Pixel, when a visitor allows marketing cookies).
 */
export function RefCapture() {
  useEffect(() => {
    try {
      const url = new URL(location.href);
      if (!url.searchParams.has("ref")) return;
      const code = url.searchParams.get("ref")?.trim().toLowerCase() ?? "";
      url.searchParams.delete("ref");
      history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
      if (!/^[a-z0-9_-]{1,32}$/.test(code)) return;
      const s = useApp.getState();
      if (s.profile.referredBy || s.profile.onboarded) return; // an existing account was not referred by this link
      s.setProfile({ referredBy: code });
    } catch {}
  }, []);
  return null;
}
