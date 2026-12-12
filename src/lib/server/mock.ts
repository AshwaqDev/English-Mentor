import type { AiProvider } from "./provider";

export const mockProvider: AiProvider = {
  async createSession() { return { provider: "mock" }; },
  async createReport(_level, _turns, _wav, targets) {
    await new Promise((r) => setTimeout(r, 900));
    return {
      takeawayAr: "مع yesterday الفعل يصير ماضي: I went",
      summaryAr: "هذا تقرير تجريبي وليس تحليلًا لكلامك. سيظهر هنا ملخص مكالمتك الحقيقية.",
      speaking: { cefr: "A2", grammar: 4, vocabulary: 5, fluency: 5, pronunciation: 6, noteAr: "تجريبي: أكثر ما يحدّ مستواك الآن هو أزمنة الأفعال." },
      strengthsAr: ["كمّلت المحادثة بالإنجليزي"],
      corrections: [
        { said: "Yesterday I go to the market with my brother.", natural: "Yesterday I went to the market with my brother.", kind: "grammar", rule: "Past simple", topic: "past_simple", pattern: "subject + past verb + finished time",
          mistakeAr: "استخدمت go وهو فعل مضارع، لكن الحدث صار أمس.", causeAr: "في العربية الكلمة «أمس» تكفي لتوضيح الزمن، لكن في الإنجليزية لازم الفعل نفسه يتغير.",
          tipAr: "مع yesterday نستخدم الماضي البسيط: go تصير went.", examples: ["I visited my aunt last week.", "We ate at home yesterday."], quiz: { question: "Last night she ___ (watch) a movie.", answer: "watched" } },
        { said: "I am agree with you.", natural: "I agree with you.", kind: "grammar", rule: "Verb vs. adjective", topic: "verb_be", pattern: "subject + agree + with ...",
          mistakeAr: "أضفت am قبل agree، لكن agree فعل وليس صفة.", causeAr: "نقول بالعربي «أنا موافق» فنترجم «موافق» كصفة ونضع am قبلها.",
          tipAr: "الفعل agree لا يحتاج am قبله.", examples: ["She agrees with the plan.", "Do you agree with me?"], quiz: { question: "We ___ with your idea.", answer: "agree" } },
      ],
      pronunciation: [{ word: "people", hintAr: "أغلق شفتيك وأخرج هواء مع حرف p حتى لا يصير b." }],
      upgrades: [
        { said: "I was very tired after work.", upgraded: "I was totally worn out after work.", expression: "worn out", cefr: "B1", whyAr: "أقوى وأكثر طبيعية من very tired." },
        { said: "The food was very good.", upgraded: "The food was delicious.", expression: "delicious", cefr: "A2", whyAr: "كلمة وحدة أدق من very good للأكل." },
      ],
      targets: targets.map((expression, i) => ({ expression, status: i === 0 ? "owned" as const : "not_used" as const, evidence: "" })),
    };
  },
};
