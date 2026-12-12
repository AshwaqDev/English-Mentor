/** Fixed grammar topics, so the same mistake groups together across reports. */
export const topics = {
  past_simple: { en: "Past simple", ar: "الماضي البسيط" },
  present_perfect: { en: "Present perfect", ar: "المضارع التام" },
  present_simple: { en: "Present simple", ar: "المضارع البسيط" },
  third_person_s: { en: "He / she / it + s", ar: "إضافة s مع he/she/it" },
  continuous: { en: "Continuous (-ing) tenses", ar: "الأزمنة المستمرة ‎-ing" },
  future: { en: "Future: will / going to", ar: "المستقبل" },
  verb_be: { en: "The verb be (am / is / are)", ar: "فعل be: ‏am / is / are" },
  articles: { en: "Articles: a / an / the", ar: "أدوات النكرة والتعريف" },
  prepositions: { en: "Prepositions", ar: "حروف الجر" },
  questions: { en: "Questions: do / does / did", ar: "صياغة الأسئلة" },
  negatives: { en: "Negatives", ar: "النفي" },
  word_order: { en: "Word order", ar: "ترتيب الكلمات" },
  plurals: { en: "Plurals and countable nouns", ar: "الجمع والمعدود" },
  pronouns: { en: "Pronouns", ar: "الضمائر" },
  gerund_infinitive: { en: "-ing or to + verb", ar: "‏-ing أو to + فعل" },
  modals: { en: "Can / should / must", ar: "الأفعال المساعدة" },
  conditionals: { en: "Conditionals (if)", ar: "جمل الشرط" },
  comparatives: { en: "Comparatives", ar: "المقارنة" },
  adjectives_adverbs: { en: "Adjectives and adverbs", ar: "الصفات والظروف" },
  word_choice: { en: "Word choice", ar: "اختيار الكلمة" },
  collocations: { en: "Natural word pairs", ar: "تراكيب طبيعية" },
  register: { en: "Tone and politeness", ar: "النبرة والأدب" },
  other: { en: "Other", ar: "أخرى" },
} as const;
export type Topic = keyof typeof topics;
export const topicIds = Object.keys(topics) as [Topic, ...Topic[]];

// Reports saved before topics existed only have a free-text rule name.
const guesses: [RegExp, Topic][] = [
  [/present perfect/i, "present_perfect"], [/third.?person|-s\b|subject.?verb agreement|agreement/i, "third_person_s"],
  [/past (simple|tense)|simple past|irregular/i, "past_simple"], [/continuous|progressive|-ing form/i, "continuous"],
  [/present simple|simple present/i, "present_simple"], [/future|will|going to/i, "future"],
  [/\bbe\b|to be|copula|auxiliary/i, "verb_be"], [/article|\ba\/an\b/i, "articles"], [/preposition/i, "prepositions"],
  [/question/i, "questions"], [/negat/i, "negatives"], [/word order|order/i, "word_order"],
  [/plural|countable|uncountable/i, "plurals"], [/pronoun/i, "pronouns"], [/gerund|infinitive/i, "gerund_infinitive"],
  [/modal|can|should|must/i, "modals"], [/conditional|\bif\b/i, "conditionals"], [/compar|superlative/i, "comparatives"],
  [/adjective|adverb/i, "adjectives_adverbs"], [/collocation/i, "collocations"], [/register|tone|polite|formal/i, "register"],
  [/word choice|vocabulary|verb vs|verb choice/i, "word_choice"],
];
export const guessTopic = (rule = ""): Topic => guesses.find(([re]) => re.test(rule))?.[1] ?? "other";
