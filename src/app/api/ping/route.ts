// Opened every few minutes while the app is open, so a sleeping free Render instance
// is awake by the time someone taps Start. Touches no paid API.
export const dynamic = "force-dynamic";
export function GET() { return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }); }
