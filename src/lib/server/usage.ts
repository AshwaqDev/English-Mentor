import { CALL_SECONDS } from "../limits";

/**
 * Daily caps for a public site with no sign-in. Counts live in memory, so a restart
 * (or a free Render instance sleeping) resets them. The site-wide cap is the real cost
 * ceiling: per-visitor counting relies on IP headers that can be spoofed.
 */
const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
export const usageEnabled = () => process.env.NODE_ENV === "production" || process.env.USAGE_LIMITS === "true";
const limits = () => {
  const perVisitorCalls = Math.max(1, Math.floor(num(process.env.DAILY_MINUTES_PER_VISITOR, 20) / (CALL_SECONDS / 60)));
  const siteCalls = num(process.env.DAILY_CALLS_SITE, 30);
  // A report follows each call; allow a couple of retries.
  // A plan is written every few calls, plus the odd manual refresh.
  return { perVisitorCalls, siteCalls, perVisitorReports: perVisitorCalls + 3, siteReports: siteCalls + 10, perVisitorPlans: 4, sitePlans: siteCalls,
    // A short answer per line the learner saves from a report afterwards.
    perVisitorExplains: 20, siteExplains: siteCalls * 4 };
};

type Kind = "call" | "report" | "plan" | "explain";
let day = "";
const counts = new Map<string, number>();
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
function roll() { const d = today(); if (d !== day) { day = d; counts.clear(); } }

/** Rightmost X-Forwarded-For entry is the one Render's proxy added; earlier ones come from the client. */
export function visitorKey(req: Request): string {
  const xff = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return xff?.at(-1) ?? "local";
}

export type UsageResult = { ok: true; release: () => void } | { ok: false; error: "limit" | "site_limit" };

export function take(kind: Kind, visitor: string): UsageResult {
  if (!usageEnabled()) return { ok: true, release: () => {} };
  roll();
  const l = limits();
  const [mine, site] = {
    call: [l.perVisitorCalls, l.siteCalls], report: [l.perVisitorReports, l.siteReports],
    plan: [l.perVisitorPlans, l.sitePlans], explain: [l.perVisitorExplains, l.siteExplains],
  }[kind];
  const vk = `${kind}:${visitor}`, sk = `${kind}:*`;
  if ((counts.get(sk) ?? 0) >= site) return { ok: false, error: "site_limit" };
  if ((counts.get(vk) ?? 0) >= mine) return { ok: false, error: "limit" };
  counts.set(vk, (counts.get(vk) ?? 0) + 1);
  counts.set(sk, (counts.get(sk) ?? 0) + 1);
  const d = day;
  let done = false;
  return { ok: true, release: () => {
    if (done || d !== day) return;
    done = true;
    counts.set(vk, Math.max(0, (counts.get(vk) ?? 1) - 1));
    counts.set(sk, Math.max(0, (counts.get(sk) ?? 1) - 1));
  } };
}
export const resetUsageForTests = () => { day = ""; counts.clear(); };
