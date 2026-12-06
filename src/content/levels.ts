export const levels = ["beginner", "intermediate", "advanced", "native"] as const;
export type Level = (typeof levels)[number];
export const isLevel = (v: unknown): v is Level => levels.includes(v as Level);

/** How long a learner can pause before Nour treats their turn as finished. Learners pause to think mid-sentence. */
export const pauseMs: Record<Level, number> = { beginner: 1600, intermediate: 1300, advanced: 1000, native: 800 };
