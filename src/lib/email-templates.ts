import { BRAND } from "./brand";
import { LEGAL } from "./legal";
import { PLANS, RENEWAL_TEXT, planOf, type PlanId } from "./plans";

/**
 * Plain, compliant email templates. Pure functions (tested in scripts/verify.cjs); src/lib/server/email.ts sends them.
 * - Every email names the sender and carries the postal address (CAN-SPAM). LEGAL.entityAddress is a placeholder
 *   until the owner fills it in.
 * - Non-transactional mail (the welcome email) carries a one-click unsubscribe link and List-Unsubscribe headers.
 *   Transactional mail (receipts, renewal and cancellation notices, payment problems) is about the member's own
 *   account or payment, so it has no unsubscribe link, and says why it was sent.
 * - The auto-renewal acknowledgement is the one required after a subscription starts (California's automatic renewal
 *   law and similar): the renewal terms, the price, how to cancel, and when cancellation takes effect.
 * - Nothing here promises returns or implies real trading. Every value put into the HTML is escaped.
 */
export type EmailKind = "welcome" | "receipt" | "cancellation" | "auto_renewal" | "payment_failed";

export const TRANSACTIONAL: Record<EmailKind, boolean> = {
  welcome: false,
  receipt: true,
  cancellation: true,
  auto_renewal: true,
  payment_failed: true,
};

export interface EmailContext {
  /** Public origin, for links. */
  siteUrl: string;
  /** Required for non-transactional mail. */
  unsubscribeUrl?: string;
}

export type EmailData =
  | { kind: "welcome"; displayName?: string | null }
  | { kind: "receipt"; plan: PlanId; amount: number; currency: string; invoiceNumber?: string | null; invoiceUrl?: string | null; periodEnd?: number | null }
  | { kind: "auto_renewal"; plan: PlanId; amount?: number | null; currency?: string | null; periodEnd?: number | null }
  | { kind: "cancellation"; plan: PlanId; endsAt?: number | null }
  | { kind: "payment_failed"; plan: PlanId; invoiceUrl?: string | null };

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
  transactional: boolean;
}

const DISCLAIMER = `${BRAND.name} is an educational simulator. No real money, no real trades. Not investment advice.`;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}

/** Cents to "$30.00" (or the currency's own symbol). */
export function money(amountCents: number | null | undefined, currency: string | null | undefined): string {
  const cur = (currency || "usd").toUpperCase();
  const n = Number.isFinite(amountCents) ? (amountCents as number) / 100 : 0;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(n);
  } catch {
    return `${n.toFixed(2)} ${cur}`;
  }
}

/** Unix seconds to "December 27, 2026" (UTC, so every reader sees the same date Stripe uses). */
export function day(unixSeconds: number | null | undefined): string | null {
  if (!unixSeconds || !Number.isFinite(unixSeconds)) return null;
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

type Block = { p: string } | { li: string[] } | { link: [string, string] };

function build(subject: string, blocks: Block[], ctx: EmailContext, transactional: boolean): RenderedEmail {
  const site = ctx.siteUrl.replace(/\/$/, "");
  const why = transactional
    ? `You're receiving this because it is about your ${BRAND.name} account or a payment you made.`
    : `You're receiving this because you created a ${BRAND.name} account.`;
  const footerText = [DISCLAIMER, why, ...(transactional ? [] : [`Unsubscribe: ${ctx.unsubscribeUrl ?? ""}`]), `${LEGAL.entityName}, ${LEGAL.entityAddress}`];

  const text = [
    ...blocks.map((b) => ("p" in b ? b.p : "li" in b ? b.li.map((x) => `- ${x}`).join("\n") : `${b.link[0]}: ${site}${b.link[1]}`)),
    "--",
    ...footerText,
  ].join("\n\n");

  const body = blocks
    .map((b) =>
      "p" in b
        ? `<p style="margin:0 0 16px">${escapeHtml(b.p)}</p>`
        : "li" in b
          ? `<ul style="margin:0 0 16px;padding-left:20px">${b.li.map((x) => `<li style="margin:0 0 6px">${escapeHtml(x)}</li>`).join("")}</ul>`
          : `<p style="margin:0 0 16px"><a href="${escapeHtml(site + b.link[1])}" style="color:#1f3d8a">${escapeHtml(b.link[0])}</a></p>`,
    )
    .join("\n");
  const unsub = transactional ? "" : `<p style="margin:0 0 8px"><a href="${escapeHtml(ctx.unsubscribeUrl ?? "")}" style="color:#555">Unsubscribe</a></p>`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#ffffff;color:#1b1f1c;font:16px/1.5 -apple-system,Segoe UI,Arial,sans-serif">
<div style="max-width:560px;margin:0 auto">
<p style="margin:0 0 24px;font-weight:700;letter-spacing:.08em">${escapeHtml(BRAND.name.toUpperCase())}</p>
${body}
<hr style="border:0;border-top:1px solid #d8dcd6;margin:24px 0">
<div style="font-size:13px;color:#555">
<p style="margin:0 0 8px">${escapeHtml(DISCLAIMER)}</p>
<p style="margin:0 0 8px">${escapeHtml(why)}</p>
${unsub}
<p style="margin:0">${escapeHtml(LEGAL.entityName)}, ${escapeHtml(LEGAL.entityAddress)}</p>
</div></div></body></html>`;
  return { subject, text, html, transactional };
}

export function renderEmail(data: EmailData, ctx: EmailContext): RenderedEmail {
  const t = TRANSACTIONAL[data.kind];
  if (!t && !ctx.unsubscribeUrl) throw new Error("non-transactional email needs an unsubscribe link");
  switch (data.kind) {
    case "welcome": {
      const name = (data.displayName ?? "").trim().slice(0, 40);
      return build(
        `Welcome to ${BRAND.name}`,
        [
          { p: name ? `Hi ${name},` : "Hi," },
          { p: `Your ${BRAND.name} account is ready. You practice with $100,000 in simulated money, and Nova, an AI coach, reviews the process behind every trade.` },
          { li: ["Your progress is saved to your account, so you can pick it up on another device.", "You can export or delete your account at any time in Settings.", "Nova is an AI coach. It can be wrong, and nothing it says is investment advice."] },
          { link: ["Open Vantage", "/dashboard"] },
        ],
        ctx,
        false,
      );
    }
    case "receipt": {
      const p = PLANS[planOf(data.plan)];
      const next = day(data.periodEnd);
      return build(
        `Your ${BRAND.name} receipt${data.invoiceNumber ? ` ${data.invoiceNumber}` : ""}`,
        [
          { p: `Thank you. We received ${money(data.amount, data.currency)} for ${BRAND.name} ${p.name}.` },
          { li: [`Plan: ${p.name}, ${money(p.price * 100, data.currency)} a month`, ...(data.invoiceNumber ? [`Invoice: ${data.invoiceNumber}`] : []), ...(next ? [`Paid through: ${next}`] : []), RENEWAL_TEXT] },
          ...(data.invoiceUrl && /^https:\/\//.test(data.invoiceUrl) ? [{ p: `Invoice and receipt from our payment processor (Stripe): ${data.invoiceUrl}` }] : []),
          { link: ["Manage or cancel your plan in Settings", "/settings#membership"] },
        ],
        ctx,
        true,
      );
    }
    case "auto_renewal": {
      const p = PLANS[planOf(data.plan)];
      const price = data.amount ? money(data.amount, data.currency) : money(p.price * 100, data.currency);
      const next = day(data.periodEnd);
      return build(
        `Your ${p.name} subscription renews automatically`,
        [
          { p: `This confirms your ${BRAND.name} ${p.name} subscription and its renewal terms. Please keep this email.` },
          {
            li: [
              `Price: ${price} a month, billed monthly.`,
              `It renews automatically every month until you cancel.${next ? ` The next renewal is on ${next}.` : ""}`,
              "Cancel anytime in Settings → Membership → Cancel plan. That is one click, with no questions.",
              "If you cancel, you keep your plan until the end of the period you already paid for, and you are not charged again.",
              `Refunds: ${LEGAL.refundPolicy}.`,
            ],
          },
          { link: ["Read section 15 of the Terms (paid plans)", "/terms#paid-plans"] },
          { link: ["Manage or cancel your plan", "/settings#membership"] },
        ],
        ctx,
        true,
      );
    }
    case "cancellation": {
      const p = PLANS[planOf(data.plan)];
      const ends = day(data.endsAt);
      return build(
        `Your ${p.name} plan is cancelled`,
        [
          { p: `We've cancelled your ${BRAND.name} ${p.name} plan. You won't be charged again.` },
          { p: ends ? `You keep ${p.name} until ${ends}. After that you're on Free.` : "You're now on Free." },
          { p: "Your trades, lessons and journal stay in your account. You can export or delete them in Settings." },
          { link: ["See plans", "/upgrade"] },
        ],
        ctx,
        true,
      );
    }
    case "payment_failed": {
      const p = PLANS[planOf(data.plan)];
      return build(
        `We couldn't take your ${BRAND.name} payment`,
        [
          { p: `Your card was declined for ${BRAND.name} ${p.name}. Our payment processor will try again over the next few days.` },
          { p: "To keep your plan, update your card in Settings → Membership → Manage billing. If the payment still fails, your account moves to Free and nothing else is charged." },
          ...(data.invoiceUrl && /^https:\/\//.test(data.invoiceUrl) ? [{ p: `Pay or view the invoice: ${data.invoiceUrl}` }] : []),
          { link: ["Manage billing", "/settings#membership"] },
        ],
        ctx,
        true,
      );
    }
  }
}
