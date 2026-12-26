export const CALL_SECONDS = 10 * 60;
export const WARN_SECONDS = 60;
export const RATE = 16000;
/** Largest report request: transcript text only, no audio. */
export const MAX_REPORT_BYTES = 4_000_000;
/** Nour starts closing the call at the first quiet moment after this many seconds are left. */
export const WRAP_SECONDS = 75;
export const WRAP_CUE = "[About one minute is left in the call. In at most three short sentences: tell the learner one specific thing they did well, how today's goal went if there was one, and what to work on next time. Then say goodbye warmly. Do not ask a new question.]";
export const START_CUE = "[The call just connected. Greet the learner and begin.]";
