import { z } from "zod";

const correction = z.object({
  said: z.string().describe("What the learner actually said, mistakes included, verbatim"),
  natural: z.string().describe("A more natural English version that keeps their meaning"),
  kind: z.enum(["grammar", "phrasing"]),
  rule: z.string().describe("Standard English name of the rule"),
  pattern: z.string().describe("The reusable structure, in English"),
  tipAr: z.string().describe("Why the rule applies to this sentence, in simple Arabic"),
  examples: z.array(z.string()).describe("Exactly two new English example sentences"),
});
const pronunciation = z.object({
  word: z.string(),
  hintAr: z.string().describe("Short Arabic hint on mouth position or sound"),
});
export const reportSchema = z.object({
  summaryAr: z.string().describe("Two warm, honest sentences in simple Arabic"),
  strengthsAr: z.array(z.string()).describe("One or two specific strengths, in Arabic"),
  corrections: z.array(correction).describe("At most 5 high-impact mistakes; empty if none"),
  pronunciation: z.array(pronunciation).describe("At most 3, only what was clearly audible; empty if unsure"),
  nextPrompt: z.string().describe("One English sentence or question to practise next"),
  nextTipAr: z.string().describe("One short practical next step in Arabic"),
});
export type Report = z.infer<typeof reportSchema>;

export const turnsSchema = z.array(z.object({
  role: z.enum(["user", "mentor"]), text: z.string().max(8000),
})).max(400);
export type Turn = z.infer<typeof turnsSchema>[number];
