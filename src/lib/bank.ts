import type { Choice, Part, Question, Session } from "./types";
import p1 from "../../data/ocean-part-1.json" with { type: "json" };
import p2 from "../../data/ocean-part-2.json" with { type: "json" };
import p3 from "../../data/ocean-part-3.json" with { type: "json" };
import p4 from "../../data/ocean-part-4.json" with { type: "json" };
import p5 from "../../data/ocean-part-5.json" with { type: "json" };
import p6 from "../../data/ocean-part-6.json" with { type: "json" };
import p7 from "../../data/ocean-part-7.json" with { type: "json" };
import vocab from "../../data/quest-vocabulary.json" with { type: "json" };
import r1 from "../../data/reading-test-1.json" with { type: "json" };
import r2 from "../../data/reading-test-2.json" with { type: "json" };
import r3 from "../../data/reading-test-3.json" with { type: "json" };
import r4 from "../../data/reading-test-4.json" with { type: "json" };
import r5 from "../../data/reading-test-5.json" with { type: "json" };
import r6 from "../../data/reading-test-6.json" with { type: "json" };

export const bank = [
  ...p1,
  ...p2,
  ...p3,
  ...p4,
  ...p5,
  ...p6,
  ...p7,
  ...vocab,
  ...r1,
  ...r2,
  ...r3,
  ...r4,
  ...r5,
  ...r6,
] as Question[];
export const byId = Object.fromEntries(bank.map((q) => [q.id, q])) as Record<string, Question>;
export const parts: Part[] = [1, 2, 3, 4, 5, 6, 7];
export const partNames: Record<Part, string> = {
  1: "照片描述",
  2: "应答问题",
  3: "简短对话",
  4: "简短独白",
  5: "短句填空",
  6: "段落填空",
  7: "阅读理解",
};
export const vocabulary = bank.filter((q) => q.source === "quest");
export const papers = [1, 2, 3, 4, 5, 6];
export const reading = (n: number) => bank.filter((q) => q.paperId === "reading-test-" + n);
export const sectionCounts = [6, 25, 39, 30, 30, 16, 54];
export const groupOf = (q: Question) => q.groupId || q.id;
export function groups(rows: Question[]) {
  const sets = new Map<string, Question[]>();
  for (const q of rows) {
    const key = groupOf(q);
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key)!.push(q);
  }
  return Array.from(sets.values());
}

// Stable across reload, history review and devices restoring a backup.
export function shuffle<T>(rows: readonly T[], seed: number) {
  const result = rows.slice();
  for (let i = result.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((seed / 4294967296) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function displayOptions(q: Question, s: Pick<Session, "seed" | "shuffle">) {
  // Keep recorded responses, document-position questions, and explanations
  // referring to option letters in their authored order.
  if (
    !s.shuffle ||
    q.part <= 2 ||
    q.source === "reading" ||
    /(?<![a-zA-Z])[A-D](?![a-zA-Z])/.test(q.explanation.join(" ")) ||
    /position|insert|above|below/i.test(q.prompt) ||
    q.options.some((o) =>
      /^\s*(?:\[|\()?[1-4A-D](?:\]|\))?\s*$|all of the above|both [a-d] and [a-d]/i.test(o.text),
    )
  )
    return q.options;
  let seed = s.seed;
  for (const ch of q.id) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  return shuffle(q.options, seed);
}
export function letter(q: Question, s: Session, answer?: Choice) {
  const index = displayOptions(q, s).findIndex((o) => o.id === answer);
  return index < 0 ? "—" : "ABCD"[index];
}

// Rotate whole recordings so each of six papers is repeatable. Some listening
// materials are necessarily shared between different mock exams.
export function listening(n: number) {
  return parts.slice(0, 4).flatMap((part) => {
    const units = shuffle(groups(bank.filter((q) => q.part === part)), 4357 + part);
    const size = sectionCounts[part - 1] / units[0].length;
    const chosen: Question[][] = [];
    const scripts = new Set<string>();
    for (let j = 0; j < units.length && chosen.length < size; j++) {
      const unit = units[((n - 1) * size + j) % units.length];
      const script = unit[0].audioText!;
      if (scripts.has(script)) continue;
      scripts.add(script);
      chosen.push(unit);
    }
    return chosen.flat();
  });
}

export function drill(candidates: Question[], target: number, seed: number, random: boolean) {
  const units = groups(candidates);
  const queues = parts.map((part) => {
    const selected = units.filter((unit) => unit[0].part === part);
    return random ? shuffle(selected, seed + part) : selected;
  });
  if (!random) {
    const ordered: Question[] = [];
    for (const unit of units) {
      if (ordered.length >= target) break;
      ordered.push(...unit);
    }
    return ordered;
  }
  // Pick the least represented available Part first. Keep all members of
  // each selected unit adjacent and use the same order in the answer card.
  const slots = parts.map(() => [] as Question[]);
  for (let size = 0; size < target; ) {
    const available = slots.map((_, i) => i).filter((i) => queues[i].length);
    if (!available.length) break;
    const i = available.sort((a, b) => slots[a].length - slots[b].length)[0];
    const unit = queues[i].pop()!;
    slots[i].push(...unit);
    size += unit.length;
  }
  return slots.flat();
}
export function byMaterial(rows: Question[]) {
  // Preserve the chosen ranking of groups, restore source order within them.
  const order = new Map(bank.map((q, i) => [q.id, i]));
  return groups(rows).flatMap((g) => g.sort((a, b) => order.get(a.id)! - order.get(b.id)!));
}
