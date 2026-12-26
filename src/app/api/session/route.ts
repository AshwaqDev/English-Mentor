import { z } from "zod";
import { levels, pauseMs } from "@/content/levels";
import { learnerSchema } from "@/lib/memory";
import { cleanTargets, plain } from "@/lib/server/targets";
import { targetsSchema } from "@/lib/report-schema";
import { findPractice } from "@/content/practice";
import { topicIds } from "@/content/topics";
import { fail, guard } from "@/lib/server/guard";
import { mentorPrompt } from "@/lib/server/prompts";
import { take, visitorKey } from "@/lib/server/usage";
import { getProvider } from "@/lib/server/provider";

const point = z.object({ topic: z.enum(topicIds), task: z.string().trim().min(1).max(400) });
const body = z.object({ mode: z.enum(["free", "roleplay", "guided"]), level: z.enum(levels), practiceId: z.string().max(40).optional(), targets: targetsSchema.optional(),
  focus: point.optional(), goal: point.optional(), learner: learnerSchema.optional(),
  rules: z.array(z.object({ topic: z.enum(topicIds), example: z.string().max(200) })).max(3).optional() });

export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", 400);
  const { mode, level, practiceId, targets, focus, goal, learner } = parsed.data;
  // Everything the browser sends into the prompt is kept to plain single lines.
  const clean = (x?: typeof goal) => x && { topic: x.topic, task: plain(x.task, 400) };
  const known = learner && { ...learner, about: learner.about.map((x) => plain(x)).filter(Boolean),
    ...(learner.level ? { level: { ...learner.level, needs: learner.level.needs.map((x) => plain(x, 300)).filter(Boolean) } } : {}),
    last: learner.last.map((c) => ({ ...c, topic: plain(c.topic), followUp: plain(c.followUp) })) };
  const rules = (parsed.data.rules ?? []).map((r) => ({ topic: r.topic, example: plain(r.example) })).filter((r) => r.example);
  if (mode !== "free" && !findPractice(mode, practiceId)) return fail("bad_request", 400);
  const usage = take("call", visitorKey(req));
  if (!usage.ok) return fail(usage.error, 429);
  try {
    return Response.json(await getProvider().createSession(mentorPrompt(mode, level, practiceId, cleanTargets(targets), clean(focus), rules, clean(goal), known), { pauseMs: pauseMs[level] }), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    usage.release();
    console.error("session:", e instanceof Error ? e.message : "unknown error");
    return fail("provider", 502);
  }
}
