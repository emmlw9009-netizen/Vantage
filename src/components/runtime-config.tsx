"use client";

import { createContext, useContext } from "react";
import { CONFIG_OFF, runtimeConfig, setRuntimeConfig, type RuntimeConfig } from "@/lib/runtime-config";

const Ctx = createContext<RuntimeConfig>(CONFIG_OFF);

/**
 * Hands the server's on/off switches (accounts, payments, Google sign-in, email) to the browser. The root layout
 * renders it with publicConfig(), so only booleans cross over, never a key. Without keys every switch is off.
 */
export function ConfigProvider({ value, children }: { value: RuntimeConfig; children: React.ReactNode }) {
  // also published to non-React code (plans.ts, the store); idempotent, the same value on every render
  setRuntimeConfig(value);
  return <Ctx.Provider value={runtimeConfig()}>{children}</Ctx.Provider>;
}

export function useRuntimeConfig(): RuntimeConfig {
  return useContext(Ctx);
}
