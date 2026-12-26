import { z } from "zod";
import { topicIds } from "@/content/topics";
import { MAX_FACTS } from "@/lib/memory";
import { isLevel } from "@/content/levels";
import { MAX_REPORT_BYTES } from "@/lib/limits";
import { targetsSchema, turnsSchema } from "@/lib/report-schema";
import { cleanTargets, keepGivenTargets, keepNewItems, plain, settleGoal } from "@/lib/server/targets";
import { fail, guard } from "@/lib/server/guard";
import { ProviderBusyError } from "@/lib/server/errors";
import { take, visitorKey } from "@/lib/server/usage";
import { getProvider } from "@/lib/server/provider";

const contextSchema = z.object({
  goal: z.object({ topic: z.enum(topicIds), task: z.string().max(400) }).optional(),
  about: z.array(z.string().max(300)).max(MAX_FACTS),
});

export const maxDuration = 120;

// The report is made from the transcript only; no audio is accepted.
export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const length = Number(req.headers.get("content-length"));
  if (!length || length > MAX_REPORT_BYTES) return fail("too_large", 413);
  const usage = take("report", visitorKey(req));
  if (!usage.ok) return fail(usage.error, 429);
  try {
    const form = await req.formData().catch(() => null);
    let raw: unknown = null;
    try { raw = JSON.parse(String(form?.get("turns"))); } catch { /* handled below */ }
    const turns = turnsSchema.safeParse(raw);
    const level = form?.get("level");
    if (!isLevel(level)) { usage.release(); return fail("bad_request", 400); }
    if (!turns.success || !turns.data.some((t) => t.role === "user")) { usage.release(); return fail("bad_request", 400); }
    let rawTargets: unknown = [];
    try { rawTargets = JSON.parse(String(form?.get("targets") ?? "[]")); } catch { /* handled below */ }
    const parsedTargets = targetsSchema.safeParse(rawTargets);
    if (!parsedTargets.success) { usage.release(); return fail("bad_request", 400); }
    const targets = cleanTargets(parsedTargets.data);
    let rawContext: unknown = null;
    try { rawContext = JSON.parse(String(form?.get("context") ?? '{"about":[]}')); } catch { /* handled below */ }
    const context = contextSchema.safeParse(rawContext);
    if (!context.success) { usage.release(); return fail("bad_request", 400); }
    const { goal, about } = context.data;
    const report = keepGivenTargets(await getProvider().createReport(level, turns.data, targets, {
      goal: goal && { topic: goal.topic, task: plain(goal.task, 400) }, about: about.map((x) => plain(x)).filter(Boolean) }), targets);
    return Response.json(settleGoal(keepNewItems(report, targets, turns.data), goal), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    usage.release();
    // Zod/JSON errors can contain report text, so log only the error type.
    console.error("report:", e instanceof Error ? e.name : "unknown error");
    if (e instanceof ProviderBusyError) return fail("busy", 503);
    return fail("provider", 502);
  }
}
