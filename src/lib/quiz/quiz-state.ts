/** The quiz kept on the device, and only there: name, answers, seed and the week. Works from memory when storage is off. */
import { parseQuizSaved, type QuizSaved } from "./quiz-flow";
import { QUIZ_KEY } from "./quiz-key";

let memory: QuizSaved | null = null;

export function readQuiz(): QuizSaved | null {
  try {
    const raw = localStorage.getItem(QUIZ_KEY);
    if (raw) return parseQuizSaved(JSON.parse(raw));
  } catch { /* storage unavailable */ }
  return memory;
}
export function writeQuiz(s: QuizSaved): void {
  memory = s;
  try { localStorage.setItem(QUIZ_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
export function clearQuiz(): void {
  memory = null;
  try { localStorage.removeItem(QUIZ_KEY); } catch { /* storage unavailable */ }
}
export function newSeed(): string {
  try { return crypto.randomUUID(); } catch { /* older in-app browsers */ }
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, "0")).join("");
}
