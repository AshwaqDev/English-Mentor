import { z } from "zod";
import { topicIds } from "@/content/topics";

const correction = z.object({
  said: z.string().describe("What the learner actually said, mistakes included, verbatim"),
  natural: z.string().describe("The improved full sentence, keeping their meaning"),
  kind: z.enum(["grammar", "phrasing"]),
  rule: z.string().describe("Standard English name of the rule"),
  topic: z.enum(topicIds).describe("The topic from the fixed list that this mistake belongs to"),
  pattern: z.string().describe("The reusable structure, in English"),
  mistakeAr: z.string().describe("Exactly what is wrong in their sentence, naming the words, in simple Arabic"),
  causeAr: z.string().describe("Why Arabic speakers often make this mistake, if Arabic influence explains it; otherwise empty"),
  tipAr: z.string().describe("The rule explained for this sentence, in simple Arabic"),
  examples: z.array(z.string()).describe("Exactly two new English example sentences"),
  quiz: z.object({
    question: z.string().describe("A new English sentence with ___ where the learner must apply the rule"),
    answer: z.string().describe("The word or words for the blank"),
  }),
  fixes: z.array(z.object({
    from: z.string().describe("The wrong words, exactly as in said; empty if words were only added"),
    to: z.string().describe("The right words, exactly as in natural; empty if words were only removed"),
    whyAr: z.string().describe("Why, in one short simple Arabic sentence"),
  })).describe("Every separate change from said to natural, most important first, at most 3"),
  practice: z.object({
    wrong: z.string().describe("A new short sentence with the same main mistake, on a different topic"),
    right: z.string().describe("That sentence corrected"),
  }),
});
const score = (what: string) => z.number().int().min(0).max(10).describe(`${what}, 1-10; 0 if there was too little evidence`);
export const cefrLevels = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
const speaking = z.object({
  cefr: z.enum(cefrLevels).describe("Estimated CEFR speaking level from this call"),
  grammar: score("Grammar accuracy"),
  vocabulary: score("Range and precision of words"),
  fluency: score("Flow judged from the transcript: sentence length, linking, fillers and restarted sentences"),
  noteAr: z.string().describe("One Arabic sentence on what most limits their level now"),
});
const upgrade = z.object({
  said: z.string().describe("A correct but basic sentence the learner said, verbatim"),
  upgraded: z.string().describe("A more natural or higher-level way to say it, same meaning"),
  expression: z.string().describe("The key phrase to learn, as written in a phrasebook, e.g. 'worn out'"),
  cefr: z.enum(cefrLevels).describe("CEFR level of the expression"),
  whyAr: z.string().describe("A few Arabic words on what it adds"),
});
export const targetStatuses = ["owned", "prompted", "not_used"] as const;
const target = z.object({
  expression: z.string().describe("One target expression, exactly as given"),
  status: z.enum(targetStatuses),
  evidence: z.string().describe("The learner's exact sentence using it, or empty"),
});
export const newKinds = ["word", "phrase", "question"] as const;
export const newItemSchema = z.object({
  text: z.string().describe("The word, phrase or question opening, exactly as Nour said it, no placeholders, e.g. 'How come'"),
  kind: z.enum(newKinds).describe("word: one word; phrase: a fixed phrase or collocation; question: a way to ask something"),
  meaningAr: z.string().describe("What it means or when to use it, in a few simple Arabic words"),
  example: z.string().describe("Nour's exact sentence from the call that contains it"),
  cefr: z.enum(cefrLevels).describe("CEFR level of the item"),
  saved: z.boolean().describe("True only if it comes from a line the learner saved (MENTOR ⭐)"),
});
export const goalStatuses = ["reached", "partly", "not_yet", "not_tried"] as const;
export type GoalStatus = (typeof goalStatuses)[number];
export const reportSchema = z.object({
  takeawayAr: z.string().describe("The single most useful thing to remember, one short Arabic sentence naming the English word or pattern"),
  summaryAr: z.string().describe("Two warm, honest sentences in simple Arabic"),
  speaking,
  strengthsAr: z.array(z.string()).describe("One or two specific strengths, in Arabic"),
  corrections: z.array(correction).describe("At most 5 high-impact mistakes; empty if none"),
  upgrades: z.array(upgrade).describe("Up to 5 correct but basic sentences, each said more naturally; empty if none"),
  targets: z.array(target).describe("One entry per given target expression; empty if none were given"),
  newForYou: z.array(newItemSchema).describe("One item per saved line (MENTOR ⭐), then up to 5 useful words, phrases or question forms Nour used that are likely new to the learner; empty if none"),
  goal: z.object({
    status: z.enum(goalStatuses).describe("How the learner did on the goal of this call; not_tried if no goal was given"),
    noteAr: z.string().describe("One short, simple Arabic sentence to the learner on how the goal went, or empty if no goal was given"),
  }),
  memory: z.object({
    topicAr: z.string().describe("What the call was mainly about, in 2 to 8 Arabic words; empty if nothing in particular"),
    followUpAr: z.string().describe("One thing in the learner's life to ask about next time, as a short Arabic phrase with its real date if it has one; empty if none"),
    learned: z.array(z.string()).describe("Up to 4 new lasting facts about the learner, each a short Arabic label and value such as «الشغل: التمريض في مستشفى»; nothing about health, religion, politics or money; empty if none"),
    outdated: z.array(z.string()).describe("Entries of <known_about_learner> that are no longer true or are replaced by a learned fact, copied exactly; empty if none"),
  }),
});
export type Report = z.infer<typeof reportSchema>;
export type Speaking = Report["speaking"];
export type Upgrade = Report["upgrades"][number];
export type TargetResult = Report["targets"][number];
export type NewItem = Report["newForYou"][number];
export const skills = ["grammar", "vocabulary", "fluency"] as const;

/**
 * Shape of reports already saved in browsers. Fields added later are optional,
 * so old reports keep opening.
 */
export type StoredReport = Omit<Report, "speaking" | "corrections" | "upgrades" | "targets" | "takeawayAr" | "newForYou" | "goal" | "memory"> & {
  /** Only shown for calls that had a goal. What the call taught Nour goes to the memory, not here. */
  goal?: Report["goal"];
  takeawayAr?: string;
  /** Reports made before recordings were dropped also judged pronunciation from audio. */
  speaking?: Speaking & { pronunciation?: number };
  pronunciation?: { word: string; hintAr: string }[];
  upgrades?: Report["upgrades"];
  targets?: Report["targets"];
  newForYou?: Report["newForYou"];
  corrections: (Pick<Report["corrections"][number], "said" | "natural" | "tipAr"> & Partial<Report["corrections"][number]>)[];
};

export const turnsSchema = z.array(z.object({
  role: z.enum(["user", "mentor"]), text: z.string().max(8000),
  /** A mentor line the learner saved (tapped ⭐ or said "save that"). */
  star: z.boolean().optional(),
})).max(400);
/** Saved lines per call that the report explains. */
export const MAX_STARS = 8;
export type Turn = z.infer<typeof turnsSchema>[number];

/** Target expressions sent with a call or report. */
export const targetsSchema = z.array(z.string().max(80)).max(8);
