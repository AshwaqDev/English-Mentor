# Progress

Update this at the end of every session. Newest first.

## Done
- Progress page is one short view instead of 5 tabs of lists: level, one focus with a practice call,
  today's review and the last 7 days (`src/lib/summary.ts`). Calls, mistakes and phrases moved to a searchable archive
- `npm run check`: runs the type check, then the tests (33 passing). Listed under Commands in AGENTS.md
- Live voice call with Nour (Gemini Live), 4 levels, free talk / role-play / guided lessons
- Feedback report in Arabic: CEFR level, scores, corrections explained, strengths
- "How do I say…" coaching and target expressions carried across calls
- Speaking level trend, chart and verdict
- "My mistakes": every correction grouped by grammar topic
- Notebook: new words from calls, daily spaced review, practised in later calls
- Save Nour's lines in a call ("save that") or star them in the report
- Nour's study plan
- Usage limits per visitor and per site; deploy on Render
- No voice recording stored

## Working on now
- (nothing: write the current task here)

## Next
- Proposed, waiting for Ashwaq's OK: Nour's memory (what was said last time, measured level, one goal per call),
  then a skill path to the next level
- Ideas from README "Not done yet": sign-in, history across devices, usage counts that survive restarts

## Known bugs
- Not a bug yet: Vitest warns that `vitest.config.ts` uses ESM syntax in a file loaded as CommonJS,
  which a future Vite major version will reject. Fix later by renaming to `vitest.config.mts`
  or setting `"type": "module"` in package.json.

## Decisions, and why
- No sign-in for now: testers are anonymous. Site-wide daily call cap is the real cost limit.
- Usage counts are in memory, so they reset when the free Render server sleeps. Accepted for now.
- Audio is never stored, for privacy. Only text transcripts go to the report model.
- AI is behind the `AiProvider` interface, so the vendor can be swapped and demo mode needs no key.

## Questions for Ashwaq
- What is `r4.json` in the project root? A saved sample report? Keep it, move it, or delete it?
