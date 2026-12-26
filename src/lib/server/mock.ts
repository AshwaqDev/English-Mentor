import type { AiProvider } from "./provider";

export const mockProvider: AiProvider = {
  async createSession() { return { provider: "mock" }; },
  async createReport(_level, _turns, targets, context) {
    await new Promise((r) => setTimeout(r, 900));
    return {
      takeawayAr: "مع yesterday الفعل يصير ماضي: I went",
      summaryAr: "هذا تقرير تجريبي وليس تحليلًا لكلامك. سيظهر هنا ملخص مكالمتك الحقيقية.",
      speaking: { cefr: "A2", grammar: 4, vocabulary: 5, fluency: 5, noteAr: "تجريبي: أكثر ما يحدّ مستواك الآن هو أزمنة الأفعال." },
      strengthsAr: ["كمّلت المحادثة بالإنجليزي"],
      corrections: [
        { said: "Yesterday I go to the market with my brother.", natural: "Yesterday I went to the market with my brother.", kind: "grammar", rule: "Past simple", topic: "past_simple", pattern: "subject + past verb + finished time",
          mistakeAr: "استخدمت go وهو فعل مضارع، لكن الحدث صار أمس.", causeAr: "في العربية الكلمة «أمس» تكفي لتوضيح الزمن، لكن في الإنجليزية لازم الفعل نفسه يتغير.",
          tipAr: "مع yesterday نستخدم الماضي البسيط: go تصير went.", examples: ["I visited my aunt last week.", "We ate at home yesterday."], quiz: { question: "Last night she ___ (watch) a movie.", answer: "watched" },
          fixes: [{ from: "go", to: "went", whyAr: "مع yesterday الفعل يكون ماضي." }], practice: { wrong: "Last week we visit our grandmother.", right: "Last week we visited our grandmother." } },
        { said: "I am agree with you.", natural: "I agree with you.", kind: "grammar", rule: "Verb vs. adjective", topic: "verb_be", pattern: "subject + agree + with ...",
          mistakeAr: "أضفت am قبل agree، لكن agree فعل وليس صفة.", causeAr: "نقول بالعربي «أنا موافق» فنترجم «موافق» كصفة ونضع am قبلها.",
          tipAr: "الفعل agree لا يحتاج am قبله.", examples: ["She agrees with the plan.", "Do you agree with me?"], quiz: { question: "We ___ with your idea.", answer: "agree" },
          fixes: [{ from: "am agree", to: "agree", whyAr: "agree فعل، فما يحتاج am قبله." }], practice: { wrong: "They are agree with the decision.", right: "They agree with the decision." } },
      ],
      upgrades: [
        { said: "I was very tired after work.", upgraded: "I was totally worn out after work.", expression: "worn out", cefr: "B1", whyAr: "أقوى وأكثر طبيعية من very tired." },
        { said: "The food was very good.", upgraded: "The food was delicious.", expression: "delicious", cefr: "A2", whyAr: "كلمة وحدة أدق من very good للأكل." },
      ],
      newForYou: [
        { text: "How come", kind: "question" as const, meaningAr: "طريقة ودّية تسأل فيها «ليش؟»", example: "How come you didn't go with them?", cefr: "B1" as const, saved: false },
        { text: "catch up with", kind: "phrase" as const, meaningAr: "تلتقي بأحد وتتكلمون عن آخر الأخبار", example: "Did you catch up with your friends this weekend?", cefr: "B1" as const, saved: false },
      ],
      targets: targets.map((expression, i) => ({ expression, status: i === 0 ? "owned" as const : "not_used" as const, evidence: "" })),
      goal: context?.goal ? { status: "partly" as const, noteAr: "تجريبي: استخدمتها صح مرة، وأخطأت مرة." } : { status: "not_tried" as const, noteAr: "" },
      memory: { topicAr: "زيارة السوق", followUpAr: "السوق مع أخوك", learned: ["عنده أخ يروح معه السوق."], outdated: [] },
    };
  },
  async explain(_level, sentence) {
    await new Promise((r) => setTimeout(r, 300));
    const text = sentence.split(/\s+/).slice(0, 3).join(" ").replace(/[.?!,]+$/, "");
    return { text, kind: "phrase", meaningAr: "تجريبي: معنى العبارة يظهر هنا.", example: sentence, cefr: "B1", saved: true };
  },
  async createPlan() {
    await new Promise((r) => setTimeout(r, 600));
    return {
      noteAr: "هذه خطة تجريبية. مستواك يتحسّن، وأكثر شيء يوقفك هو زمن الماضي: ظهر في 3 مكالمات.",
      focus: [{
        topic: "past_simple", titleAr: "الماضي البسيط", whyAr: "تكرر هذا الخطأ في أغلب مكالماتك.",
        example: { said: "Yesterday I go to the market.", natural: "Yesterday I went to the market." },
        lessonAr: "إذا الحدث خلص في الماضي، الفعل نفسه يتغير. go تصير went.",
        examples: ["I watched a movie last night.", "We visited my uncle on Friday."],
        taskAr: "احكِ لنور عن نهاية أسبوعك واستخدم 5 أفعال ماضي على الأقل.",
        coachEn: "Ask the learner about their last weekend and listen for past simple verbs.",
      }],
      nextLevelAr: ["اربط أفكارك بـ because و so بدل الجمل القصيرة."],
    };
  },
};
