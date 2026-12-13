import { planInputSchema } from "@/lib/plan";
import { fail, guard } from "@/lib/server/guard";
import { ProviderBusyError } from "@/lib/server/errors";
import { take, visitorKey } from "@/lib/server/usage";
import { getProvider } from "@/lib/server/provider";

export const maxDuration = 120;

/** Writes the learner's study plan from a summary of their saved calls (no transcripts, no audio). */
export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const length = Number(req.headers.get("content-length"));
  if (!length || length > 100_000) return fail("too_large", 413);
  const parsed = planInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", 400);
  const usage = take("plan", visitorKey(req));
  if (!usage.ok) return fail(usage.error, 429);
  try {
    return Response.json(await getProvider().createPlan(parsed.data), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    usage.release();
    console.error("plan:", e instanceof Error ? e.name : "unknown error");
    if (e instanceof ProviderBusyError) return fail("busy", 503);
    return fail("provider", 502);
  }
}
