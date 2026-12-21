import { isTheme } from "./display-config.ts";
import type { Question, Session, StudyState } from "./types";

type Bank = Record<string, Question>;
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && !!v && !Array.isArray(v);
const nonnegative = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

function validIds(value: unknown, bank?: Bank): value is string[] {
  return (
    Array.isArray(value) &&
    new Set(value).size === value.length &&
    value.every(
      (id) =>
        typeof id === "string" && id.length > 0 && id.length <= 256 && (!bank || Object.hasOwn(bank, id)),
    )
  );
}

function validSession(v: unknown, bank?: Bank): v is Session {
  if (
    !record(v) ||
    typeof v.id !== "string" ||
    !/^[-a-z0-9]{1,80}$/i.test(v.id) ||
    typeof v.title !== "string" ||
    v.title.length > 160 ||
    (v.mode !== "exam" && v.mode !== "practice") ||
    !nonnegative(v.seed) ||
    typeof v.shuffle !== "boolean" ||
    !nonnegative(v.started) ||
    !nonnegative(v.elapsed) ||
    !validIds(v.ids, bank) ||
    !v.ids.length ||
    !record(v.answers) ||
    !record(v.checked) ||
    !validIds(v.marked, bank) ||
    !nonnegative(v.index) ||
    !Number.isInteger(v.index) ||
    v.index >= v.ids.length ||
    (v.split !== undefined && (v.split !== 100 || v.ids.length !== 200))
  )
    return false;
  const ids = new Set(v.ids),
    answers = v.answers;
  return (
    v.marked.every((id) => ids.has(id)) &&
    [v.finished, v.limit, v.deadline, v.readingStarted].every((n) => n === undefined || nonnegative(n)) &&
    Object.entries(answers).every(
      ([id, answer]) =>
        ids.has(id) &&
        (bank
          ? bank[id].options.some((o) => o.id === answer)
          : typeof answer === "string" && /^[A-D]$/.test(answer)),
    ) &&
    Object.entries(v.checked).every(
      ([id, time]) => ids.has(id) && Object.hasOwn(answers, id) && nonnegative(time),
    )
  );
}

// Keep the D1 route independent of the full question bank. Pass the installed bank
// on the client to additionally validate every stored ID and selected answer.
export function validBackup(value: unknown, bank?: Bank): value is StudyState {
  if (!record(value) || value.version !== 1 || !record(value.settings)) return false;
  const settings = value.settings;
  return (
    isTheme(settings.theme) &&
    nonnegative(settings.fontSize) &&
    settings.fontSize >= 14 &&
    settings.fontSize <= 28 &&
    [settings.lookup, settings.pen, settings.swipe, settings.autoplay, settings.shuffle].every(
      (v) => typeof v === "boolean",
    ) &&
    validIds(value.favorites, bank) &&
    validIds(value.mastered, bank) &&
    validIds(value.knownWords, bank) &&
    Array.isArray(value.sessions) &&
    value.sessions.every((session) => validSession(session, bank)) &&
    new Set(value.sessions.map((s) => s.id)).size === value.sessions.length
  );
}
