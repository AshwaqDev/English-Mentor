import { z } from "zod";
import { levels, pauseMs } from "@/content/levels";
import { cleanTargets } from "@/lib/server/targets";
import { targetsSchema } from "@/lib/report-schema";
import { findPractice } from "@/content/practice";
import { fail, guard } from "@/lib/server/guard";
import { mentorPrompt } from "@/lib/server/prompts";
import { take, visitorKey } from "@/lib/server/usage";
import { getProvider } from "@/lib/server/provider";

const body = z.object({ mode: z.enum(["free", "roleplay", "guided"]), level: z.enum(levels), practiceId: z.string().max(40).optional(), targets: targetsSchema.optional() });

export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", 400);
  const { mode, level, practiceId, targets } = parsed.data;
  if (mode !== "free" && !findPractice(mode, practiceId)) return fail("bad_request", 400);
  const usage = take("call", visitorKey(req));
  if (!usage.ok) return fail(usage.error, 429);
  try {
    return Response.json(await getProvider().createSession(mentorPrompt(mode, level, practiceId, cleanTargets(targets)), { pauseMs: pauseMs[level] }), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    usage.release();
    console.error("session:", e instanceof Error ? e.message : "unknown error");
    return fail("provider", 502);
  }
}
