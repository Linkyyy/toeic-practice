import type { Part, Question, Session } from "./types";

export type Period = "week" | "month";
type Bank = Record<string, Question>;
type Tally = { answered: number; correct: number };
const dayMs = 86_400_000;
const order: Part[] = [1, 2, 3, 4, 5, 6, 7];

// Use local calendar dates as integer keys. A local day need not be exactly 24 hours.
export function calendarDay(timestamp: number) {
  const date = new Date(timestamp);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs;
}
export function dayDate(day: number) {
  return new Date(day * dayMs);
}
export function percentage({ answered, correct }: Tally) {
  return answered ? Math.round((correct * 100) / answered) : null;
}
export function answerStatus(session: Session, question: Question) {
  const answer = session.answers[question.id];
  if (!answer) return "empty";
  if (!session.finished && (session.mode === "exam" || !session.checked[question.id])) return "selected";
  return answer === question.correctOptionId ? "correct" : "wrong";
}

export function studyReport(sessions: Session[], bank: Bank, today: number, period: Period, offset: number) {
  const date = dayDate(today);
  const week = period === "week";
  const start = week
    ? today - ((date.getUTCDay() + 6) % 7) + offset * 7
    : Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) / dayMs;
  const until = week
    ? start + 7
    : Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset + 1, 1) / dayMs;
  const days = Array.from({ length: until - start }, (_, i) => ({ day: start + i, answered: 0, correct: 0 }));
  const parts = order.map((part) => ({ part, answered: 0, correct: 0 }));
  const unique = new Set<string>();
  const active = new Set<number>();
  const all = { answered: 0, correct: 0, completed: 0 };
  const range = { answered: 0, correct: 0 };
  for (const session of sessions) {
    if (session.mode === "exam" && !session.finished) continue;
    if (session.finished && calendarDay(session.finished) <= today) all.completed++;
    for (const id of session.ids) {
      const q = bank[id];
      const timestamp = session.checked[id] || session.finished;
      if (!q || !session.answers[id] || !timestamp) continue;
      const day = calendarDay(timestamp);
      if (day > today) continue;
      active.add(day);
      unique.add(id);
      const correct = Number(answerStatus(session, q) === "correct");
      all.answered++;
      all.correct += correct;
      if (day < start || day >= until) continue;
      for (const bucket of [range, parts[q.part - 1], days[day - start]]) {
        bucket.answered++;
        bucket.correct += correct;
      }
    }
  }
  let streak = 0;
  for (let day = active.has(today) ? today : today - 1; active.has(day); day--) streak++;
  return { all, unique: unique.size, streak, range, days, parts, start, end: Math.min(today, until - 1) };
}
