export const CALL_SECONDS = 10 * 60;
export const WARN_SECONDS = 60;
export const RATE = 16000;
/** Spoken audio kept for the report. 16-bit mono at 16 kHz, kept under Gemini's inline request size. */
export const MAX_AUDIO_BYTES = 12_000_000;
export const START_CUE = "[The call just connected. Greet the learner and begin.]";
