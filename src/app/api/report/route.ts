import { isLevel } from "@/content/levels";
import { MAX_AUDIO_BYTES } from "@/lib/limits";
import { targetsSchema, turnsSchema } from "@/lib/report-schema";
import { cleanTargets, keepGivenTargets } from "@/lib/server/targets";
import { fail, guard } from "@/lib/server/guard";
import { ProviderBusyError } from "@/lib/server/errors";
import { take, visitorKey } from "@/lib/server/usage";
import { getProvider } from "@/lib/server/provider";

export const maxDuration = 120;

// Audio is only held in memory for this request; nothing is written to disk or logged.
export async function POST(req: Request) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const length = Number(req.headers.get("content-length"));
  if (!length || length > MAX_AUDIO_BYTES + 1_000_000) return fail("too_large", 413);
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
    const audio = form?.get("audio");
    const wav = audio instanceof File && audio.size > 44 ? new Uint8Array(await audio.arrayBuffer()) : null;
    if (wav && wav.length > MAX_AUDIO_BYTES + 44) return fail("too_large", 413);
    return Response.json(keepGivenTargets(await getProvider().createReport(level, turns.data, wav, targets), targets), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    usage.release();
    // Zod/JSON errors can contain report text, so log only the error type.
    console.error("report:", e instanceof Error ? e.name : "unknown error");
    if (e instanceof ProviderBusyError) return fail("busy", 503);
    return fail("provider", 502);
  }
}
