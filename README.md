# English Mentor

Live voice English practice for Arabic speakers. Start a call, talk, end it, get a feedback report.

## Run locally

Needs Node 20.9+.

    npm install
    cp .env.example .env.local     # add GEMINI_API_KEY (paid tier)
    npm run dev

Open http://localhost:3100. With no key, set `MOCK_AI=true` in `.env.local` for a labelled demo (fixed replies).

Use headphones if the mentor hears itself through your speakers.

Checks: `npm test`, `npm run typecheck`, `npm run build`.

## Structure

    src/content/        scenarios, lesson scripts, Arabic and English UI text
    src/components/     home, call and report screens
    src/hooks/useCall   call state: mic, playback, interrupt, timer
    src/lib/voice/      VoiceSession interface + Gemini Live and demo adapters, audio
    src/lib/server/     AiProvider interface + Gemini and demo adapters, prompts, request guard
    src/app/api/        session (one-use token) and report endpoints

## How it works

1. The server creates a short-lived Gemini token with the model, prompt and voice locked in.
2. The browser streams audio directly to Gemini Live. The API key never leaves the server.
3. During the call, the browser keeps the learner's speech in memory, without silences (up to about 6 minutes of speech).
4. On end, speech and transcript go to a second model for the report. The app never stores audio.
   Google's own API data terms apply. Reports and transcripts stay in browser local storage.

## Deploy on Render

`render.yaml` defines a free web service. In Render: **New > Blueprint**, connect this repo, and paste your Gemini key when asked.

There is **no sign-in**: anyone with the link can use it, billed to your Gemini key. Limits protect you:

- Each visitor (by IP): 20 minutes a day (each call counts as 10).
- Whole site: 30 calls a day (`DAILY_CALLS_SITE`). This is the real cost ceiling, since IP addresses can be faked.
- Calls stop after 10 minutes in the browser; the token itself expires after about 11.

Counts are in memory, so they reset when the free instance sleeps or redeploys.
Change limits in Render > Environment. Also set a budget alert on the Google project behind your key.
Free instances sleep after 15 idle minutes; the first visit then takes about a minute. While the app is open, it pings `/api/ping` every 4 minutes so the server stays awake until someone taps Start.

## Not done yet

Sign-in (testers are anonymous), saved history across devices (reports stay in each browser), persistent usage counts.
