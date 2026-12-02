import type { AiProvider } from "./provider";

export const mockProvider: AiProvider = {
  async createSession() { return { provider: "mock" }; },
  async createReport() {
    await new Promise((r) => setTimeout(r, 900));
    return {
      summaryAr: "هذا تقرير تجريبي وليس تحليلًا لكلامك. سيظهر هنا ملخص مكالمتك الحقيقية.",
      strengthsAr: ["كمّلت المحادثة بالإنجليزي"],
      corrections: [
        { said: "Yesterday I go to the market with my brother.", natural: "Yesterday I went to the market with my brother.", kind: "grammar", rule: "Past simple", pattern: "subject + past verb + finished time", examples: ["I visited my aunt last week.", "We ate at home yesterday."], tipAr: "مع yesterday نستخدم الماضي: go تصير went." },
        { said: "I am agree with you.", natural: "I agree with you.", kind: "grammar", rule: "Verb vs. adjective", pattern: "subject + agree + with ...", examples: ["She agrees with the plan.", "Do you agree with me?"], tipAr: "كلمة agree فعل، فلا نضع قبلها am." },
      ],
      pronunciation: [{ word: "people", hintAr: "أغلق شفتيك وأخرج هواء مع حرف p حتى لا يصير b." }],
      nextPrompt: "Tell me three things you did last weekend.",
      nextTipAr: "سجّل ثلاث جمل في الماضي اليوم وقلها بصوت عالٍ.",
    };
  },
};
