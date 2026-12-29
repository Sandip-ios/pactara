import { afterEach, describe, expect, it, vi } from "vitest";
import { EMPTY_SETUP_ANSWERS, dietOptions, rhythmOptions, setupSub, type SetupAnswers } from "../plan-setup-flow";
import {
  QUIZ_FOOD_SUB,
  answersKey, cleanName, cleanQuizAnswers, firstOpenQuiz, nextQuizStep, parseQuizSaved, previousQuizStep, quizButton, quizInput, quizPercent, quizQuestions, quizRhythms, quizSub, quizTitle,
  dropOldWeek, resultTitle, saveTitle, settleStep, stepsUpTo, type QuizSaved, type QuizState, type QuizStep,
} from "../quiz/quiz-flow";
import { quizSetupProgress, quizSetupStep, quizSetupSteps } from "../new-signup";
import { parseSavedPage } from "../quiz/quiz-saved-page";
import { replaceTitle } from "../quiz/saved-plan-copy";
import { clearQuiz, readQuiz, writeQuiz } from "../quiz/quiz-state";
import { QUIZ_WEEK_VERSION, type QuizWeek } from "../quiz/quiz-types";
import { detectDevice, readUtm } from "../quiz/quiz-visitor";

const full: SetupAnswers = { ...EMPTY_SETUP_ANSWERS, want: "both", goal: "glutes", experience: "some", equipment: ["band"], days: [0, 2, 4], diet: "classic", avoid: ["Fish"], rhythm: "3-meals" };
const state = (a: Partial<SetupAnswers> = {}, name = "Maya"): QuizState => ({ name, answers: { ...full, ...a } });
const week: QuizWeek = { v: QUIZ_WEEK_VERSION, workouts: null, meals: null };
const saved = (step: QuizStep, x: Partial<QuizSaved> = {}): QuizSaved => ({ step, name: "Maya", answers: full, seed: "abcdef12", utm: {}, result: { key: answersKey(state()), week }, ...x });

describe("the quiz's paths", () => {
  it("asks only what each choice needs, in the approved order, and never the split", () => {
    expect(quizQuestions(full)).toEqual(["name", "want", "goal", "experience", "equipment", "days", "diet", "avoid", "rhythm"]);
    expect(quizQuestions({ ...full, want: "work" })).toEqual(["name", "want", "goal", "experience", "equipment", "days"]);
    expect(quizQuestions({ ...full, want: "meals" })).toEqual(["name", "want", "goal", "diet", "avoid", "rhythm"]);
  });
  it("puts 'Last one.' and the right button on whichever question is last", () => {
    const last = (want: SetupAnswers["want"]) => { const s = state({ want }); const q = quizQuestions(s.answers).at(-1)!; return [quizTitle(q, s)[0], quizButton(q, s.answers)]; };
    expect(last("work")).toEqual(["Last one.", "Build my workouts"]);
    expect(last("meals")).toEqual(["Last one.", "Build my meals"]);
    expect(last("both")).toEqual(["Last one.", "Build my workouts and meals"]);
    expect(quizTitle("days", state())).toEqual(["Which days can you train?"]);
    expect(quizButton("days", full)).toBe("Continue");
  });
  it("fills the bar a tenth at a time on the full path and never goes backward", () => {
    expect(quizQuestions(full).map((q) => quizPercent(q, full))).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90]);
    for (const want of ["work", "meals"] as const) {
      const a = { ...full, want };
      const bar = [quizPercent("name", EMPTY_SETUP_ANSWERS), quizPercent("want", EMPTY_SETUP_ANSWERS), ...quizQuestions(a).slice(2).map((q) => quizPercent(q, a))];
      expect(bar).toEqual([...bar].sort((x, y) => x - y));
    }
  });
  it("goes forward and back through the same questions", () => {
    for (const want of ["work", "meals", "both"] as const) {
      const a = { ...full, want };
      const q = quizQuestions(a);
      q.forEach((step, i) => {
        expect(nextQuizStep(step, a)).toBe(q[i + 1] ?? "building");
        expect(previousQuizStep(step, a)).toBe(q[i - 1] ?? "opening");
      });
      expect(previousQuizStep("result", a)).toBe(q.at(-1));
      expect(stepsUpTo("result", a)).toEqual(["opening", ...q, "result"]);
    }
    expect(previousQuizStep("android", full)).toBe("result");
    expect(previousQuizStep("opening", full)).toBeNull();
  });
  it("offers no Keto and no eating window, and keeps Lose fat", () => {
    expect(quizRhythms().map((r) => r.value)).toEqual(["3-meals-snacks", "3-meals", "2-meals"]);
    expect(quizRhythms().at(-1)).toEqual({ value: "2-meals", label: "2 meals", hint: "Two big meals, no snacks" });
    // The app keeps its own words.
    expect(rhythmOptions(false).find((r) => r.value === "2-meals")!.hint).toBe("Two bigger meals");
    expect(quizSub("avoid", full)).toBe("We'll leave these out of your plan.");
    expect(setupSub("avoid", full)).toBe("Tap it and we'll keep it off your plate.");
    expect(QUIZ_FOOD_SUB).toBe("We'll skip these when we can.");
    expect(dietOptions(true).map((d) => d.value)).not.toContain("keto");
    expect(cleanQuizAnswers({ ...full, goal: "fat_loss", diet: "keto", rhythm: "16-8" })).toMatchObject({ goal: "fat_loss", diet: null, rhythm: null });
  });
});

describe("the first name", () => {
  it("is trimmed, at most 30 characters, with a capital first letter", () => {
    expect(cleanName("  maya ")).toBe("Maya");
    expect(cleanName("élodie   anne")).toBe("Élodie anne");
    expect(cleanName("McKenna")).toBe("McKenna");
    expect(cleanName("a".repeat(50))).toHaveLength(30);
    expect(cleanName("   ")).toBe("");
    expect(quizTitle("want", state({}, "maya"))).toEqual(["What do you want help with, Maya?"]);
    expect(resultTitle("maya")).toBe("Maya, your plan is ready");
    expect(firstOpenQuiz(state({}, " "))).toBe("name");
  });
  it("never leaves the device, and only the answers of the path are asked about", () => {
    expect(JSON.stringify(quizInput(state(), "abcdef12", "2026-12-28"))).not.toContain("Maya");
    expect(quizInput(state({ want: "work" }), "abcdef12", "2026-12-28")).toEqual({ want: "work", goal: "glutes", seed: "abcdef12", today: "2026-12-28", experience: "some", equipment: ["band"], days: [0, 2, 4] });
    expect(quizInput(state({ rhythm: null }), "abcdef12", "2026-12-28")).toBeNull();
  });
});

describe("coming back to the quiz", () => {
  afterEach(() => { vi.unstubAllGlobals(); clearQuiz(); });
  it("resumes on the same screen with the same answers", () => {
    expect(parseQuizSaved(JSON.parse(JSON.stringify(saved("equipment"))))).toEqual(saved("equipment"));
    expect(parseQuizSaved(JSON.parse(JSON.stringify(saved("result"))))).toEqual(saved("result"));
    expect(parseQuizSaved(saved("android-done"))!.step).toBe("result");
  });
  it("never opens past a missing answer, and a week only with the answers it was made from", () => {
    expect(settleStep("rhythm", saved("rhythm", { answers: { ...full, goal: null } }))).toBe("goal");
    expect(settleStep("result", saved("result", { name: "" }))).toBe("name");
    expect(settleStep("result", saved("result", { result: null }))).toBe("building");
    expect(settleStep("result", saved("result", { answers: { ...full, days: [1] } }))).toBe("building");
    // The order they tapped things in is not a change.
    expect(answersKey(state({ avoid: ["Fish", "Soy"] }))).toBe(answersKey(state({ avoid: ["Soy", "Fish"] })));
  });
  it("builds a week kept from before the last change again, with the same answers and seed", () => {
    const old = parseQuizSaved({ ...saved("result"), result: { key: answersKey(state()), week: { v: 2, workouts: null, meals: null } } })!;
    expect(old).toMatchObject({ step: "building", result: null, seed: "abcdef12", answers: full });
    expect(answersKey(state({ rhythm: "2-meals" }))).not.toBe(answersKey(state({ rhythm: "3-meals" })));
  });
  it("starts fresh from a broken save", () => {
    for (const raw of [null, "x", {}, { step: "goal" }, { step: "nope", seed: "abcdef12" }]) expect(parseQuizSaved(raw)).toBeNull();
    expect(parseQuizSaved({ step: "days", seed: "abcdef12", name: 4, answers: { goal: "nope", days: ["x"] } })).toMatchObject({ step: "name", name: "" });
  });
  it("still works when the browser refuses storage", () => {
    const refuse = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse, removeItem: refuse });
    writeQuiz(saved("goal"));
    expect(readQuiz()).toEqual(saved("goal"));
    clearQuiz();
    expect(readQuiz()).toBeNull();
  });
});

describe("the device and the campaign", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  it("tells iPhone, iPad, Android and computers apart, also inside TikTok and Instagram", () => {
    expect(detectDevice({ userAgent: `${iphone} Version/18.1 Mobile/15E148 Safari/604.1`, maxTouchPoints: 5 })).toBe("iphone");
    expect(detectDevice({ userAgent: `${iphone} Mobile/15E148 Instagram 360.0.0.0`, maxTouchPoints: 5 })).toBe("iphone");
    expect(detectDevice({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S921B; wv) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 trill_370 BytedanceWebview", maxTouchPoints: 5 })).toBe("android");
    expect(detectDevice({ userAgent: "Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X)", maxTouchPoints: 5 })).toBe("ipad");
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15";
    expect(detectDevice({ userAgent: mac, platform: "MacIntel", maxTouchPoints: 5 })).toBe("ipad");
    expect(detectDevice({ userAgent: mac, platform: "MacIntel", maxTouchPoints: 0 })).toBe("computer");
    expect(detectDevice({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", maxTouchPoints: 10 })).toBe("computer");
    expect(detectDevice({ userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/130.0", maxTouchPoints: 5 })).toBe("unknown");
    expect(detectDevice({})).toBe("unknown");
  });
  it("reads only the four campaign tags, never an email in one", () => {
    expect(readUtm("?utm_source=tiktok&utm_medium=bio&utm_campaign=jan&utm_content=a&name=Maya")).toEqual({ utm_source: "tiktok", utm_medium: "bio", utm_campaign: "jan", utm_content: "a" });
    expect(readUtm("?utm_source=maya@example.com")).toEqual({});
  });
});

describe("saving the plan", () => {
  it("is one step after the result, with Back, and reopens on the form", () => {
    expect(previousQuizStep("save", full)).toBe("result");
    expect(previousQuizStep("too-young", full)).toBe("save");
    expect(parseQuizSaved(saved("save"))?.step).toBe("save");
    expect(parseQuizSaved(saved("too-young"))?.step).toBe("save");
    // Without its week there is nothing to save yet.
    expect(settleStep("save", { ...saved("save"), result: null })).toBe("building");
    expect(saveTitle("maya")).toBe("Save your plan, Maya");
    expect(replaceTitle(["Muscle in 3 Days"])).toBe("Replace Muscle in 3 Days with this plan?");
  });
  it("builds the week again once it is too old to save", () => {
    const made = (startDate: string) => saved("save", { result: { key: answersKey(state()), week: { ...week, workouts: { save: { startDate } } } as unknown as QuizWeek } });
    expect(dropOldWeek(made("2026-12-01"), "2026-12-31").step).toBe("save");
    expect(dropOldWeek(made("2026-12-01"), "2027-01-01")).toMatchObject({ step: "building", result: null });
  });
  it("keeps only what the saved page shows", () => {
    const page = { name: "maya", email: "m@example.com", ageNote: true, cards: { workout: { name: "Bridge day", photo: "band" }, meal: null }, utm: { utm_source: "ig" }, answers: full, password: "x" };
    expect(parseSavedPage(page)).toEqual({ name: "Maya", email: "m@example.com", ageNote: true, newAccount: false, cards: { workout: { name: "Bridge day", photo: "band" }, meal: null }, utm: { utm_source: "ig" } });
    expect(parseSavedPage({ ...page, newAccount: true })).toMatchObject({ newAccount: true });
    expect(parseSavedPage({ ...page, newAccount: false })).toMatchObject({ newAccount: false });
    expect(parseSavedPage({ email: "m@example.com", cards: {} })).toBeNull();
  });
  it("asks a new account only for what is left: username, privacy for adults, photo, crew", () => {
    expect(quizSetupSteps(true).slice(0, 4)).toEqual(["username", "privacy", "photo", "method"]);
    expect(quizSetupSteps(false).slice(0, 3)).toEqual(["username", "photo", "method"]);
    const at = (x: object, step?: string) => quizSetupStep({ adult: true, username: "maya", privacyChosen: true, ...x }, step);
    expect(at({ username: null }, "new-photo")).toBe("username");
    expect(at({ privacyChosen: false }, "new-method")).toBe("privacy");
    expect(at({ privacyChosen: false, adult: false })).toBe("photo");
    expect(at({}, "new-method")).toBe("method");
    expect(at({}, "new-plan")).toBe("photo");
    const bar = quizSetupSteps(true).map((s) => quizSetupProgress(s, true).percent);
    expect(bar).toEqual([...bar].sort((a, b) => a - b));
  });
});
