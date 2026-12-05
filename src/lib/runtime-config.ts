/**
 * Which integrations this deployment has switched on, as plain booleans. The server works them out from its
 * environment (src/lib/integrations.ts) and the root layout hands them to the browser through <ConfigProvider>.
 * No key or secret ever crosses: only these four yes/no answers. Everything defaults to off, which is the app as it
 * always was: local storage, test-mode plans, no accounts.
 */
export interface RuntimeConfig {
  /** Supabase accounts (sign-in, server-side consent, export and deletion, import of local progress). */
  accounts: boolean;
  /** Stripe payments: real checkout replaces the test-mode plan switch. Needs accounts. */
  payments: boolean;
  /** The "Continue with Google" button. Needs accounts. */
  googleSignIn: boolean;
  /** Resend email. */
  email: boolean;
}

export const CONFIG_OFF: RuntimeConfig = Object.freeze({ accounts: false, payments: false, googleSignIn: false, email: false });

let current: RuntimeConfig = CONFIG_OFF;

/** Only <ConfigProvider> calls this, with the server's answer. Anything that is not exactly `true` is off. */
export function setRuntimeConfig(c: Partial<RuntimeConfig> | null | undefined) {
  const accounts = c?.accounts === true;
  current = { accounts, payments: accounts && c?.payments === true, googleSignIn: accounts && c?.googleSignIn === true, email: c?.email === true };
}

export function runtimeConfig(): RuntimeConfig {
  return current;
}
