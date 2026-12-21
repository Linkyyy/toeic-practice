import test from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { bank, groupOf } from "../src/lib/bank.ts";
import { script, lineTranslations } from "../src/lib/speech.ts";
import tracks from "../public/listening/manifest.json" with { type: "json" };

test("Every listening unit has matching audio, translations and ordered cue times", () => {
  const rows = bank.filter((q) => q.part <= 4);
  assert.equal(rows.length, 302);
  assert.equal(new Set(rows.map(groupOf)).size, Object.keys(tracks).length);
  for (const q of rows) {
    const track = tracks[groupOf(q)];
    assert.ok(statSync(new URL("../public" + track.src, import.meta.url)).size > 0);
    const lines = script(q);
    assert.deepEqual(
      track.lines.map(({ text, speaker }) => ({ text, speaker })),
      lines,
      q.id,
    );
    const translations = lineTranslations(q, lines);
    assert.equal(translations.length, lines.length, q.id);
    assert.ok(
      translations.every((t) => t.trim()),
      q.id,
    );
    track.lines.forEach(({ start, end }, i) =>
      assert.ok(start >= 0 && end > start && (!i || start >= track.lines[i - 1].end), q.id),
    );
  }
});
