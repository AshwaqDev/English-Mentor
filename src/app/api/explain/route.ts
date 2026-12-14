import { z } from "zod";
import { levels } from "@/content/levels";
import { cleanExpression } from "@/lib/expressions";
import { fail, guard } from "@/lib/server/guard";
import { ProviderBusyError } from "@/lib/server/errors";
import { take, visitorKey } from "@/lib/server/usage";
import { getProvider } from "@/lib/server/provider";
import { usesExpression } from "@/lib/server/targets";

export const maxDuration = 120;
const bodySchema = z.object({ level: z.enum(levels), sentence: z.string().trim().min(2).max(600) });

/** Explains one line Nour said that the learner saved from a report: the part worth learning and its meaning. */
export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const length = Number(req.headers.get("content-length"));
  if (!length || length > 5_000) return fail("too_large", 413);
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("bad_request", 400);
  const usage = take("explain", visitorKey(req));
  if (!usage.ok) return fail(usage.error, 429);
  try {
    const { level, sentence } = parsed.data;
    const item = await getProvider().explain(level, sentence);
    const text = cleanExpression(item.text);
    // The part to learn must come from the sentence itself.
    if (!text || !usesExpression(sentence, text)) throw new Error("not in sentence");
    return Response.json({ ...item, text, example: sentence, saved: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    usage.release();
    console.error("explain:", e instanceof Error ? e.name : "unknown error");
    if (e instanceof ProviderBusyError) return fail("busy", 503);
    return fail("provider", 502);
  }
}
