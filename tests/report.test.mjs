import assert from "node:assert/strict";
import test from "node:test";
import { answerStatus, calendarDay, dayDate, percentage, studyReport } from "../src/lib/report.ts";

const bank = {
  a: { id: "a", part: 2, correctOptionId: "A" },
  b: { id: "b", part: 6, correctOptionId: "B" },
  c: { id: "c", part: 7, correctOptionId: "C" },
};
const monday = new Date(2026, 0, 5, 0, 0, 1).valueOf();
const sunday = monday - 2_000;
const today = calendarDay(monday);
const practice = {
  mode: "practice",
  ids: ["a", "b", "c"],
  answers: { a: "A", b: "A", c: "C" },
  checked: { a: sunday, b: monday },
};
const exam = { ...practice, mode: "exam" };

test("Unfinished exams never disclose results and unsubmitted answers are not scored", () => {
  const stats = studyReport([exam], bank, today, "week", 0);
  assert.equal(stats.unique, 0);
  assert.equal(stats.all.completed, 0);
  assert.equal(percentage(stats.range), null);
  assert.equal(stats.streak, 0);
  assert.equal(answerStatus(exam, bank.a), "selected");
  assert.equal(answerStatus(exam, bank.b), "selected");
  assert.equal(answerStatus(practice, bank.c), "selected");
});

test("Local Monday resets week totals and practice days count across boundaries", () => {
  const stats = studyReport([practice], bank, today, "week", 0);
  assert.equal(stats.streak, 2);
  assert.equal(stats.unique, 2);
  assert.equal(percentage(stats.all), 50);
  assert.equal(percentage(stats.range), 0);
  assert.equal(stats.parts[5].answered, 1);
  assert.equal(stats.days.length, 7);
  assert.equal(stats.days[0].day, today);
  assert.equal(stats.end, today);
  const last = studyReport([practice], bank, today, "week", -1);
  assert.equal(last.days[6].correct, 1);
  assert.equal(last.range.answered, 1);
  assert.equal(last.end, today - 1);
});

test("Retakes count in accuracy but topic coverage counts a question only once", () => {
  const retake = { ...exam, finished: monday, checked: {}, answers: { a: "B", b: "B" } };
  const stats = studyReport([practice, retake], bank, today, "month", 0);
  assert.equal(stats.unique, 2);
  assert.equal(stats.all.answered, 4);
  assert.equal(stats.all.completed, 1);
  assert.equal(stats.parts[5].correct, 1);
  assert.equal(percentage(stats.range), 50);
  assert.equal(answerStatus(retake, bank.c), "empty");
  assert.equal(answerStatus(retake, bank.b), "correct");
  assert.equal(answerStatus(retake, bank.a), "wrong");
});

test("Monthly reports handle year rollover and leap days", () => {
  const last = studyReport([], bank, today, "month", -1);
  assert.equal(dayDate(last.start).toISOString().slice(0, 10), "2025-12-01");
  const leap = studyReport([], bank, calendarDay(new Date(2024, 2, 31)), "month", -1);
  assert.equal(leap.days.length, 29);
});
