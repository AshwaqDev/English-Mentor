/** How many expressions Nour tries to bring up in one call. */
export const MAX_TARGETS = 6;
/** An expression is retired once the learner used it unprompted in this many calls. */
export const OWN_TO_RETIRE = 2;
/** Calls an expression may be targeted without ever being owned before it stops being targeted. */
export const MAX_TRIES = 4;

/** Keeps only phrase characters. Targets reach the mentor prompt, so this also blocks injected markup. */
export const cleanExpression = (s: string) =>
  s.replace(/[^\p{L}\p{N}' ,.?!-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 50);
export const expressionKey = (s: string) => cleanExpression(s).toLowerCase().replace(/[.?!,]+$/, "");
