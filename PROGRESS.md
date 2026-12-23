# Progress

Update this at the end of every session. Newest first.

## Done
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
- (choose one and write it here)
- Ideas from README "Not done yet": sign-in, history across devices, usage counts that survive restarts

## Known bugs
- (none written down yet)

## Decisions, and why
- No sign-in for now: testers are anonymous. Site-wide daily call cap is the real cost limit.
- Usage counts are in memory, so they reset when the free Render server sleeps. Accepted for now.
- Audio is never stored, for privacy. Only text transcripts go to the report model.
- AI is behind the `AiProvider` interface, so the vendor can be swapped and demo mode needs no key.

## Questions for Ashwaq
- What is `r4.json` in the project root? A saved sample report? Keep it, move it, or delete it?
