export type Mode = "free" | "roleplay" | "guided";
export interface Practice { id: string; ar: string; en: string; brief: string; steps?: string[] }

export const roleplays: Practice[] = [
  { id: "interview", ar: "مقابلة عمل", en: "Job interview", brief: "You are a friendly hiring manager. First ask which job they are applying for, then interview them one question at a time." },
  { id: "restaurant", ar: "طلب في مطعم", en: "Ordering food", brief: "You are a waiter in a busy restaurant. Take the order, offer options, and have one dish unavailable." },
  { id: "travel", ar: "في المطار", en: "At the airport", brief: "You are an airline check-in agent, then an immigration officer. Handle bags, seats and the purpose of the trip." },
  { id: "meeting", ar: "اجتماع عمل", en: "Work meeting", brief: "You are a colleague running a short project meeting. Ask for their update, one blocker and their opinion on a deadline." },
];

export const lessons: Practice[] = [
  { id: "introduce", ar: "عرّف بنفسك", en: "Introduce yourself", brief: "Give a confident 30-second introduction.", steps: [
    "Say your name and where you are from: I'm ... and I'm from ...", "Say what you do: I work as ... / I'm studying ...", "Say one thing you enjoy: I enjoy + verb-ing.", "Put all three together without stopping."] },
  { id: "past", ar: "احكِ عن الماضي", en: "Talk about the past", brief: "Use the past simple to tell a short story.", steps: [
    "Regular verbs: say two things you did yesterday (worked, watched, cooked).", "Irregular verbs: use went, saw and ate in sentences.", "Negatives: I didn't + base verb (not 'I didn't went').", "Tell a four-sentence story about last weekend."] },
  { id: "requests", ar: "اطلب بأدب", en: "Polite requests", brief: "Ask for things politely and naturally.", steps: [
    "Replace 'I want' with 'Could I have ...?'", "Ask for help: Could you + base verb ...?", "Ask permission: Is it okay if I ...?", "Make three polite requests in a hotel."] },
  { id: "opinion", ar: "عبّر عن رأيك", en: "Give your opinion", brief: "Share an opinion with a reason.", steps: [
    "Start with: I think ... / In my opinion ...", "Add a reason with because.", "Disagree politely: I see your point, but ...", "Give a four-sentence opinion about working from home."] },
  { id: "future", ar: "تحدث عن خططك", en: "Talk about plans", brief: "Use going to, will and might.", steps: [
    "Definite plans: I'm going to + base verb.", "Quick decisions: I'll + base verb.", "Uncertain plans: I might + base verb.", "Describe your plan for next month using all three."] },
];

export function findPractice(mode: Mode, id?: string): Practice | undefined {
  return (mode === "roleplay" ? roleplays : mode === "guided" ? lessons : []).find((p) => p.id === id);
}
