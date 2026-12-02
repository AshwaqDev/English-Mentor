/** Returns an error response when the request must not reach a paid API. */
export function guard(req: Request): Response | null {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  let originHost: string | null = null;
  try { originHost = origin ? new URL(origin).host : null; } catch { /* malformed */ }
  if (!originHost || originHost !== host) return fail("forbidden", 403);
  if (process.env.MOCK_AI !== "true" && !process.env.GEMINI_API_KEY) return fail("no_key", 503);
  return null;
}
export const fail = (error: string, status: number) => Response.json({ error }, { status });
