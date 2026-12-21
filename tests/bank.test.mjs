import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { basename } from "node:path";
import test from "node:test";
import manifest from "../manifest.json" with { type: "json" };
import {
  bank,
  byId,
  byMaterial,
  displayOptions,
  drill,
  groupOf,
  groups,
  letter,
  listening,
  papers,
  parts,
  reading,
  sectionCounts,
  vocabulary,
} from "../src/lib/bank.ts";
import {
  answered,
  createSession,
  empty,
  expire,
  parseBackup,
  score,
  startReading,
  statsOf,
  submit,
  withSessions,
} from "../src/lib/study.ts";

const minute = 60_000;
const started = Date.UTC(2026, 0, 20);
const ids = (rows) => rows.map((q) => q.id);
const full = [...listening(1), ...reading(1)];

test("The installed bank matches the manifest and has valid questions, source IDs, choices and keys", () => {
  assert.equal(bank.length, manifest.records);
  assert.equal(Object.keys(byId).length, bank.length);
  assert.equal(vocabulary.length, manifest.sources.quest.records);
  for (const [source, data] of Object.entries(manifest.sources)) {
    const rows = bank.filter((q) => q.source === source);
    assert.equal(rows.length, data.records);
    for (const part of parts) assert.equal(rows.filter((q) => q.part === part).length, data.parts[part] ?? 0);
  }
  for (const q of bank) {
    assert.ok(q.id && q.prompt.trim() && q.explanation[0].trim(), q.id);
    assert.ok(parts.includes(q.part), q.id);
    assert.equal(q.section, q.part <= 4 ? "listening" : "reading", q.id);
    assert.deepEqual(
      q.options.map((o) => o.id),
      [...(q.part === 2 ? "ABC" : "ABCD")],
      q.id,
    );
    const text = q.options.map((o) => o.text.trim().toLowerCase());
    assert.ok(text.every(Boolean) && new Set(text).size === text.length, q.id);
    assert.ok(
      q.options.some((o) => o.id === q.correctOptionId),
      q.id,
    );
    if (q.part === 1)
      assert.ok(statSync(new URL("../public/photos/" + basename(q.imagePath), import.meta.url)).size);
    if (q.part <= 4) assert.ok(q.audioText.trim(), q.id);
    if ([3, 4, 6, 7].includes(q.part)) assert.ok(q.groupId, q.id);
    if (q.part >= 6) assert.ok(q.passage.trim(), q.id);
    if (q.part === 6 && q.paperId) assert.ok(q.passage.includes("{{" + q.sourceQuestionNumber + "}}"), q.id);
  }
});

test("Each mock contains 200 distinct questions, an intact reading paper, and 54 distinct recordings", () => {
  assert.deepEqual(sectionCounts, [6, 25, 39, 30, 30, 16, 54]);
  assert.equal(papers.length, 6);
  const readingIds = new Set();
  for (const paper of papers) {
    const audio = listening(paper);
    const texts = reading(paper);
    const rows = [...audio, ...texts];
    assert.equal(new Set(ids(rows)).size, 200);
    assert.deepEqual(
      parts.map((part) => rows.filter((q) => q.part === part).length),
      sectionCounts,
    );
    assert.deepEqual(ids(listening(paper)), ids(audio));
    assert.deepEqual(
      texts.map((q) => q.sourceQuestionNumber),
      Array.from({ length: 100 }, (_, i) => 101 + i),
    );
    for (const q of texts) readingIds.add(q.id);
    const units = groups(audio);
    assert.deepEqual(ids(units.flat()), ids(audio));
    assert.equal(units.length, 54);
    assert.equal(new Set(units.map(([q]) => q.audioText.trim().toLowerCase())).size, 54);
    for (const unit of units) {
      assert.equal(unit.length, unit[0].part <= 2 ? 1 : 3);
      assert.ok(unit.every((q) => q.audioText === unit[0].audioText));
    }
  }
  assert.equal(readingIds.size, 600);
});

test("Random practice keeps each selected material together, in bank order, with ascending parts", () => {
  const source = new Map(groups(bank).map((unit) => [groupOf(unit[0]), ids(unit)]));
  for (const seed of [0, 1, 735, 0xffffffff]) {
    const rows = drill(bank, 75, seed, true);
    assert.ok(rows.length >= 75 && rows.length < 80);
    assert.equal(new Set(ids(rows)).size, rows.length);
    assert.deepEqual(ids(rows), ids(drill(bank, 75, seed, true)));
    assert.deepEqual([...new Set(rows.map((q) => q.part))], parts);
    assert.ok(rows.every((q, i) => i === 0 || rows[i - 1].part <= q.part));
    assert.deepEqual(ids(rows), ids(groups(rows).flat()));
    for (const unit of groups(rows)) assert.deepEqual(ids(unit), source.get(groupOf(unit[0])));
  }
  const [a, b] = groups(bank.filter((q) => q.part === 3));
  assert.deepEqual(ids(byMaterial([b[2], a[1], b[0], a[0]])), ids([b[0], b[2], a[0], a[1]]));
  assert.deepEqual(ids(drill([...a, ...b], 2, 0, false)), ids(a));
  assert.deepEqual(drill([], 10, 10, true), []);
});

test("Option shuffling is stable, preserving recorded choices and mapping displayed letters back to IDs", () => {
  const s = { seed: 501, shuffle: true };
  let changed = 0;
  for (const q of bank) {
    const displayed = displayOptions(q, s);
    assert.deepEqual(displayOptions(q, { ...s }), displayed);
    assert.deepEqual(displayOptions(q, { ...s, shuffle: false }), q.options);
    if (q.part <= 2 || q.paperId) assert.deepEqual(displayed, q.options);
    if (displayed.some((o, i) => o.id !== q.options[i].id)) changed++;
    const position = "ABCD".indexOf(letter(q, s, q.correctOptionId));
    assert.equal(displayed[position].id, q.correctOptionId);
  }
  assert.ok(changed > 0);
});

test("Timed full mock starts Reading at minute 45, even when resumed late, then submits at minute 120", () => {
  const s = createSession("整卷", full, "exam", 120, false, started);
  const change = started + 45 * minute;
  const end = started + 120 * minute;
  assert.equal(s.deadline, change);
  assert.equal(expire(s, change - 1), s);
  for (const time of [change, change + 2 * minute, end - 1]) {
    const r = expire(s, time);
    assert.equal(r.index, 100);
    assert.equal(r.readingStarted, change);
    assert.equal(r.deadline, end);
    assert.equal(r.finished, undefined);
    assert.equal(startReading(r, end), r);
  }
  const closed = expire(s, end + 15 * minute);
  assert.equal(closed.finished, end);
  assert.equal(closed.deadline, undefined);
  assert.equal(closed.elapsed, 7200);
  assert.equal(submit(closed, end + minute), closed);
});

test("Reading gets 75 minutes on early handoff and stand-alone tests. Untimed sessions stay open", () => {
  const s = createSession("整卷", full, "exam", 120, false, started);
  const handed = startReading(s, started + 20 * minute);
  assert.equal(handed.deadline, started + 95 * minute);
  const r = createSession("阅读", reading(3), "exam", 75, false, started);
  assert.equal(r.split, undefined);
  assert.equal(r.deadline, started + 75 * minute);
  assert.equal(expire(r, r.deadline).finished, r.deadline);
  for (const mode of ["practice", "exam"]) {
    const free = createSession("自由", full, mode, 0, false, started);
    assert.equal(free.deadline, undefined);
    assert.equal(expire(free, started + 300 * minute), free);
    assert.equal(startReading(free, started + minute).deadline, undefined);
  }
});

test("Only checked practice choices enter scoring. Exam selections stay out of review stats until submission", () => {
  const [a, b] = vocabulary;
  const wrong = b.options.find((o) => o.id !== b.correctOptionId).id;
  const answers = { [a.id]: a.correctOptionId, [b.id]: wrong };
  const p = {
    ...createSession("词汇", [a, b], "practice", 0, true, started),
    answers,
    checked: { [a.id]: started + minute },
  };
  assert.equal(answered(p, a.id), true);
  assert.equal(answered(p, b.id), false);
  assert.deepEqual(score(p), { count: 1, correct: 1, wrong: 0, blank: 1 });
  const finished = submit(p, started + 2 * minute);
  assert.deepEqual(finished.answers, { [a.id]: a.correctOptionId });
  assert.equal(statsOf([finished]).has(b.id), false);
  const s = { ...createSession("词汇", [a, b], "exam", 0, false, started), answers };
  assert.equal(statsOf([s]).size, 0);
  const result = submit(s, started + 3 * minute);
  assert.deepEqual(score(result), { count: 2, correct: 1, wrong: 1, blank: 0 });
  assert.equal(statsOf([result]).get(b.id).wrong, 1);
  assert.equal(statsOf([result]).get(b.id).due, result.finished + 24 * 60 * minute);
});

test("Backups keep a timed mock's phase and reject choices missing from a three-option response", () => {
  const session = startReading(
    createSession("整卷", full, "exam", 120, true, started),
    started + 45 * minute,
  );
  const q = full.find((q) => q.part === 2);
  const state = { ...empty, sessions: [{ ...session, answers: { [q.id]: "C" } }] };
  const saved = JSON.parse(JSON.stringify(state));
  assert.deepEqual(parseBackup(saved), saved);
  assert.throws(() => parseBackup({ ...empty, sessions: [{ ...session, answers: { [q.id]: "D" } }] }));
  assert.throws(() => parseBackup({ ...empty, sessions: [{ ...session, split: 50 }] }));
});

test("Reopening a session and answering correctly respect manual mastery, subsequent wrong attempts clear it", () => {
  const q = vocabulary[0],
    id = q.id;
  const s = createSession("复习", [q], "practice", 0, false, started);
  const data = { ...empty, mastered: [id], sessions: [s] };
  assert.deepEqual(withSessions(data, [{ ...s }]).mastered, [id]);
  const answer = (choice) => ({ ...s, answers: { [id]: choice }, checked: { [id]: started + minute } });
  assert.deepEqual(withSessions(data, [answer(q.correctOptionId)]).mastered, [id]);
  const wrong = answer(q.options.find((o) => o.id !== q.correctOptionId).id);
  assert.deepEqual(withSessions(data, [wrong]).mastered, []);
  assert.deepEqual(
    withSessions({ ...data, sessions: [wrong] }, [{ ...wrong, checked: { ...wrong.checked } }]).mastered,
    [id],
  );
});

test("All Part 6 papers mask the target text including the two restored fourth blanks", () => {
  for (const q of bank.filter((q) => q.source === "ocean" && q.part === 6)) {
    assert.equal(q.passage.match(/_{2,}/g).length, q.materialPerQuestion ? 1 : 4, q.id);
    if (q.prompt.includes("_____")) assert.ok(q.passage.includes(q.prompt), q.id);
  }
});
test("Part 2 uses all three response positions in each mock", () => {
  for (const n of papers) {
    const rows = listening(n).filter((q) => q.part === 2);
    for (const id of ["A", "B", "C"]) {
      const count = rows.filter((q) => q.correctOptionId === id).length;
      assert.ok(count >= 7 && count <= 10);
    }
  }
});
