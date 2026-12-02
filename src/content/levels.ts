export const levels = ["beginner", "intermediate", "advanced", "native"] as const;
export type Level = (typeof levels)[number];
export const isLevel = (v: unknown): v is Level => levels.includes(v as Level);
