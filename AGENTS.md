<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# English Mentor

Live voice English practice for Arabic speakers. The learner calls Nour (the AI mentor),
talks, ends the call, and gets a feedback report in Arabic. No sign-in. Hosted on Render (free plan).

Stack: Next.js 16, React 19, TypeScript, Tailwind 4, Zod, Vitest, Google Gemini (Live for the call,
Flash models for reports).

## Start of every session
1. Read this file and PROGRESS.md.
2. Do the "Next" task in PROGRESS.md unless I give you a different one.
3. Work on one task at a time.

## Commands
- Run: `npm run dev` → http://localhost:3100
- Demo mode, no key and no cost: `MOCK_AI=true` in `.env.local`
- Tests: `npm test`
- Type check: `npm run typecheck`
- Build: `npm run build`
- All checks (type check, then tests): `npm run check`

## Where things are
- `src/content/` – practice scenarios, levels, grammar topics, and ALL screen text (`ui.ts`, Arabic + English)
- `src/components/` – screens: App (home), CallView, ReportView, Journey (progress page), Archive, Memory, Notebook (review), Speaking
- `src/hooks/useCall.ts` – call state: mic, playback, interrupt, timer
- `src/lib/voice/` – voice session: Gemini Live adapter and mock adapter
- `src/lib/server/` – AiProvider (Gemini + mock), prompts, request guard, usage limits
- `src/app/api/` – session, report, plan, explain, ping
- `src/lib/lib.test.ts` – the tests

## Rules
- Never read, print or edit `.env.local`. Never commit any `.env` file except `.env.example`.
- The Gemini API key stays on the server. The browser only gets a short-lived token.
- Never store or upload the learner's audio. Reports stay in browser local storage.
- Every AI call goes through `AiProvider` (`src/lib/server/provider.ts`). When you add or change
  a method, update BOTH `gemini.ts` and `mock.ts`, so demo mode keeps working.
- Every new API route must call `guard()` first and respect the usage limits.
- Do not raise or remove usage limits (`limits.ts`, `usage.ts`, `render.yaml`) without asking me.
- All text the learner sees goes in `src/content/ui.ts`, in Arabic AND English. No text written directly in components.
- Grammar topics come only from the fixed list in `src/content/topics.ts`.
- Report data must match the Zod schema in `report-schema.ts`. Old saved reports must still load.
- Add or update a test in `lib.test.ts` for any change to logic in `src/lib/`.
- Never delete, skip or weaken a test to make it pass.
- Ask me before adding a new npm package.
- Do not edit the Rules section. Suggest changes to me instead.

## Done means
1. `npm test` and `npm run typecheck` both pass.
2. For changes to the call or report, it also works with `MOCK_AI=true`.
3. PROGRESS.md is updated: what changed, what's next, any new bugs.
4. One commit with a short message describing the change, like the existing ones.
