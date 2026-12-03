import { z } from "zod";

const correction = z.object({
  said: z.string().describe("What the learner actually said, mistakes included, verbatim"),
  natural: z.string().describe("The improved full sentence, keeping their meaning"),
  kind: z.enum(["grammar", "phrasing"]),
  rule: z.string().describe("Standard English name of the rule"),
  pattern: z.string().describe("The reusable structure, in English"),
  mistakeAr: z.string().describe("Exactly what is wrong in their sentence, naming the words, in simple Arabic"),
  causeAr: z.string().describe("Why Arabic speakers often make this mistake, if Arabic influence explains it; otherwise empty"),
  tipAr: z.string().describe("The rule explained for this sentence, in simple Arabic"),
  examples: z.array(z.string()).describe("Exactly two new English example sentences"),
  quiz: z.object({
    question: z.string().describe("A new English sentence with ___ where the learner must apply the rule"),
    answer: z.string().describe("The word or words for the blank"),
  }),
});
const pronunciation = z.object({
  word: z.string(),
  hintAr: z.string().describe("Short Arabic hint on mouth position or sound"),
});
const score = (what: string) => z.number().int().min(0).max(10).describe(`${what}, 1-10; 0 if there was too little evidence`);
export const cefrLevels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const speaking = z.object({
  cefr: z.enum(cefrLevels).describe("Estimated CEFR speaking level from this call"),
  grammar: score("Grammar accuracy"),
  vocabulary: score("Range and precision of words"),
  fluency: score("Flow, pauses and sentence length; needs audio"),
  pronunciation: score("Clarity of sounds and stress; needs audio"),
  noteAr: z.string().describe("One Arabic sentence on what most limits their level now"),
});
export const reportSchema = z.object({
  summaryAr: z.string().describe("Two warm, honest sentences in simple Arabic"),
  speaking,
  strengthsAr: z.array(z.string()).describe("One or two specific strengths, in Arabic"),
  corrections: z.array(correction).describe("At most 5 high-impact mistakes; empty if none"),
  pronunciation: z.array(pronunciation).describe("At most 3, only what was clearly audible; empty if unsure"),
});
export type Report = z.infer<typeof reportSchema>;
export type Speaking = Report["speaking"];
export const skills = ["grammar", "vocabulary", "fluency", "pronunciation"] as const;

/**
 * Shape of reports already saved in browsers. Fields added later are optional,
 * so old reports keep opening.
 */
export type StoredReport = Omit<Report, "speaking" | "corrections"> & {
  speaking?: Speaking;
  corrections: (Pick<Report["corrections"][number], "said" | "natural" | "tipAr"> & Partial<Report["corrections"][number]>)[];
};

export const turnsSchema = z.array(z.object({
  role: z.enum(["user", "mentor"]), text: z.string().max(8000),
})).max(400);
export type Turn = z.infer<typeof turnsSchema>[number];
