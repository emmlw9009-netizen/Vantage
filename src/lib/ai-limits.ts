/**
 * Server-side limits on the AI coach, enforced in Postgres (public.ai_consume) once accounts are configured.
 * They are a safety net against scripted abuse and runaway cost, not the product's plan limits: Free's "10 coach
 * messages a day" is counted and shown in the app (src/lib/plans.ts), by local day. The server counts by UTC day, so
 * its Free number is set above the app's to avoid refusing someone whose local day differs from UTC.
 */
export const AI_LIMITS = {
  chat: { free: 20, paid: 300, anonymous: 20, perMinute: 8 },
  review: { free: 120, paid: 300, anonymous: 60, perMinute: 15 },
} as const;

export type AiKind = keyof typeof AI_LIMITS;
