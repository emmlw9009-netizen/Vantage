"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAnyDialogOpen } from "@/lib/modal-registry";
import { COOKIE_SETTINGS_EVENT, PIXEL_ID, effectiveChoice, gpcEnabled, loadPixel, openCookieSettings, saveMarketingChoice, watchMarketingChoice, type EffectiveChoice } from "@/lib/track";

/** Live view of the marketing-cookie choice (this tab and other tabs). "unset" until the visitor chooses. */
export function useMarketingChoice(): { choice: EffectiveChoice; gpc: boolean; ready: boolean } {
  const [v, setV] = useState<{ choice: EffectiveChoice; gpc: boolean; ready: boolean }>({ choice: "unset", gpc: false, ready: false });
  useEffect(() => {
    const sync = () => setV({ choice: effectiveChoice(), gpc: gpcEnabled(), ready: true });
    sync();
    if (!PIXEL_ID) return;
    return watchMarketingChoice(sync);
  }, []);
  return v;
}

/** Equal weight for both choices; the label may wrap on a 360px phone rather than overflow its half of the row. */
const CHOICE_BTN = "btn btn-secondary min-h-11 w-full whitespace-normal px-2 py-2 text-center leading-tight";

/** Wait a beat before the first-visit banner appears, so a first-run dialog can claim the screen first. */
const FIRST_SHOW_DELAY_MS = 300;

/**
 * Marketing-cookie banner. Renders nothing unless NEXT_PUBLIC_META_PIXEL_ID is set.
 * - First visit: asks once. "Only necessary" is as easy as "Allow": same button style, same row.
 * - Global Privacy Control: never asks and never offers "Allow"; opening Cookie settings shows a one-line note.
 * - Cookie settings (footer, Settings, phone menu) reopens it at any time to change or withdraw the choice.
 * - Steps aside while a blocking Dialog is open, so it never sits inert on top of the dialog's controls.
 */
export function CookieConsent() {
  const { choice, gpc, ready } = useMarketingChoice();
  const [manage, setManage] = useState(false);
  const [delayed, setDelayed] = useState(true);
  const dialogOpen = useAnyDialogOpen();
  const ref = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const focusOnShow = useRef(false);

  useEffect(() => {
    if (!PIXEL_ID) return;
    loadPixel(); // no-op unless the visitor chose "Allow" and GPC is off
    const t = setTimeout(() => setDelayed(false), FIRST_SHOW_DELAY_MS);
    const onOpen = () => {
      const a = document.activeElement;
      opener.current = a instanceof HTMLElement && a !== document.body ? a : null;
      focusOnShow.current = true;
      setManage(true);
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, onOpen);
    return () => {
      clearTimeout(t);
      window.removeEventListener(COOKIE_SETTINGS_EVENT, onOpen);
    };
  }, []);

  const asking = ready && !delayed && choice === "unset" && !gpc;
  const visible = !!PIXEL_ID && (manage || asking) && !dialogOpen;

  // When the visitor asked for the panel, put focus in it (once it can actually show).
  useEffect(() => {
    if (visible && focusOnShow.current) {
      focusOnShow.current = false;
      ref.current?.focus();
    }
  }, [visible]);

  const close = useCallback(() => {
    const inside = !!ref.current && ref.current.contains(document.activeElement);
    const back = opener.current;
    opener.current = null;
    setManage(false);
    if (!inside) return;
    // Never leave focus on <body>: go back to the control that opened the panel, else to the page's main content.
    requestAnimationFrame(() => {
      if (back && document.contains(back)) return back.focus();
      const main = document.querySelector<HTMLElement>("main");
      if (!main) return;
      if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
      main.focus({ preventScroll: true });
    });
  }, []);

  useEffect(() => {
    if (!visible || !manage) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, manage, close]);

  if (!visible) return null;

  const choose = (c: "granted" | "denied") => {
    saveMarketingChoice(c); // withdrawing after the Pixel loaded reloads the tab
    close();
  };
  const status = choice === "granted" ? "Marketing cookies are on." : choice === "denied" ? "Marketing cookies are off." : "You haven't chosen yet.";

  return (
    <div ref={ref} tabIndex={-1} role="region" aria-label="Cookie choices" data-testid="cookie-consent" data-mode={manage ? "manage" : "ask"} className="cookie-banner float fixed inset-x-3 z-[70] mx-auto max-w-[560px] p-3 outline-none sm:p-4">
      {gpc ? (
        <>
          <p className="t-small" data-testid="cookie-gpc-note">
            Your browser sends Global Privacy Control, so marketing cookies stay off on Vantage.
          </p>
          <div className="mt-2 flex justify-end">
            <button className="btn btn-secondary" onClick={close}>
              Close
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="t-small">
            {manage ? (
              <>
                <span className="font-semibold" data-testid="cookie-status">{status}</span> Marketing cookies let us see which pages bring people to Vantage. The app works the same either way.
              </>
            ) : (
              <>We&apos;d like to use marketing cookies to see which pages bring people to Vantage. The app works the same either way.</>
            )}
          </p>
          <p className="mt-1 t-micro text-ink-2">
            Change this any time in Cookie settings.{" "}
            <Link href="/privacy#storage" className="link">
              Privacy policy
            </Link>
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button className={CHOICE_BTN} onClick={() => choose("denied")}>
              Only necessary
            </button>
            <button className={CHOICE_BTN} onClick={() => choose("granted")}>
              Allow marketing cookies
            </button>
          </div>
          {manage && (
            <div className="mt-1 flex justify-end">
              <button className="btn btn-quiet min-h-10 t-small" onClick={close}>
                Close
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** "Cookie settings" control for footers, the phone menu and Settings. Renders nothing when no Pixel ID is configured. */
export function CookieSettingsButton({ className, onBeforeOpen, children = "Cookie settings" }: { className?: string; onBeforeOpen?: () => void; children?: React.ReactNode }) {
  if (!PIXEL_ID) return null;
  return (
    <button
      type="button"
      className={className ?? "link inline-flex min-h-10 items-center"}
      data-testid="cookie-settings"
      onClick={() => {
        onBeforeOpen?.();
        openCookieSettings();
      }}
    >
      {children}
    </button>
  );
}
