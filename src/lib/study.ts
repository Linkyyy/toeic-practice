import { byId } from "./bank.ts";
import { validBackup } from "./cloud-backup-validation.ts";
import type { Mode, Question, Session, StudyState } from "./types";

export const empty: StudyState = {
  version: 1,
  settings: {
    theme: "system",
    fontSize: 18,
    lookup: true,
    pen: true,
    swipe: true,
    autoplay: false,
    shuffle: true,
  },
  favorites: [],
  mastered: [],
  knownWords: [],
  sessions: [],
};
export const storageKey = "toeic-practice.study.v1";

export function createSession(
  title: string,
  questions: Question[],
  mode: Mode,
  minutes: number,
  shuffle: boolean,
  now = Date.now(),
): Session {
  if (!questions.length) throw new Error("该范围没有可练习的题目");
  const split =
    mode === "exam" && questions.length === 200 && questions[99].part === 4 && questions[100].part === 5
      ? 100
      : undefined;
  const limit = mode === "exam" && minutes > 0 ? minutes * 60 : undefined;
  return {
    id: crypto.randomUUID(),
    title,
    mode,
    ids: questions.map((q) => q.id),
    index: 0,
    started: now,
    elapsed: 0,
    seed: Math.floor(Math.random() * 4294967296),
    shuffle,
    answers: {},
    checked: {},
    marked: [],
    split,
    limit,
    deadline: limit ? now + (split ? 2700 : limit) * 1000 : undefined,
  };
}
export function submit(s: Session, now = Date.now()): Session {
  if (s.finished) return s;
  const answers = { ...s.answers };
  if (s.mode === "practice") for (const id in answers) if (!s.checked[id]) delete answers[id];
  const checked = { ...s.checked };
  for (const id of Object.keys(answers)) checked[id] ??= now;
  return {
    ...s,
    finished: now,
    deadline: undefined,
    answers,
    checked,
    elapsed: s.limit ? Math.max(0, Math.min(s.limit, Math.round((now - s.started) / 1000))) : s.elapsed,
  };
}
export function startReading(s: Session, now = Date.now()): Session {
  if (s.readingStarted || !s.split || s.finished) return s;
  return { ...s, index: s.split, readingStarted: now, deadline: s.limit ? now + 4500_000 : undefined };
}
export function expire(s: Session, now: number) {
  if (s.finished || !s.deadline || now < s.deadline) return s;
  if (s.split && !s.readingStarted) {
    const r = startReading(s, s.deadline);
    return r.deadline && now >= r.deadline ? submit(r, r.deadline) : r;
  }
  return submit(s, s.deadline);
}
export const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((k) => k !== id) : [id, ...list];
export const accuracy = (correct: number, total: number) => (total ? Math.round((correct * 100) / total) : 0);
export function formatClock(seconds: number) {
  const n = Math.max(0, Math.floor(seconds));
  return (
    (n >= 3600 ? Math.floor(n / 3600) + ":" : "") +
    [Math.floor(n / 60) % 60, n % 60].map((x) => String(x).padStart(2, "0")).join(":")
  );
}
export function statsOf(sessions: Session[]) {
  const results = new Map<
    string,
    { wrong: number; right: number; latest: number; streak: number; due: number }
  >();
  const attempts = sessions
    .filter((s) => s.finished || s.mode === "practice")
    .flatMap((s) => Object.entries(s.checked).map(([id, at]) => ({ id, at, answer: s.answers[id] })))
    .sort((a, b) => a.at - b.at);
  for (const { id, at, answer } of attempts) {
    if (!answer) continue;
    const r = results.get(id) ?? { wrong: 0, right: 0, latest: 0, streak: 0, due: 0 };
    if (answer === byId[id].correctOptionId) {
      r.right++;
      r.streak++;
    } else {
      r.wrong++;
      r.streak = 0;
    }
    r.latest = at;
    r.due = at + [1, 3, 7, 14, 30][Math.min(4, r.streak)] * 86400000;
    results.set(id, r);
  }
  return results;
}
export type Stats = ReturnType<typeof statsOf>;
export function answered(s: Session, id: string) {
  return Boolean(s.mode === "practice" ? s.checked[id] : s.answers[id]);
}
export function score(s: Session) {
  const ids = s.ids;
  const correct = ids.filter((id) => answered(s, id) && s.answers[id] === byId[id].correctOptionId).length;
  const count = ids.filter((id) => answered(s, id)).length;
  return { count, correct, wrong: count - correct, blank: ids.length - count };
}
export function parseBackup(data: unknown): StudyState {
  if (!validBackup(data, byId)) throw new Error("数据格式或题库版本不兼容，未覆盖本机记录");
  return {
    version: 1,
    settings: data.settings,
    favorites: data.favorites,
    mastered: data.mastered,
    knownWords: data.knownWords,
    sessions: data.sessions,
  };
}

// Opening a record or answering it correctly must not undo manual mastery.
export function withSessions(state: StudyState, sessions: Session[]): StudyState {
  if (!state.mastered.length) return { ...state, sessions };
  const previous = new Map(state.sessions.map((s) => [s.id, s]));
  const changed = sessions.filter((s) => previous.get(s.id)?.checked !== s.checked);
  const mastered = state.mastered.filter(
    (id) =>
      !changed.some(
        (s) =>
          s.checked[id] && !previous.get(s.id)?.checked[id] && s.answers[id] !== byId[id].correctOptionId,
      ),
  );
  return { ...state, sessions, mastered };
}
