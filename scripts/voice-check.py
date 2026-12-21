"""Validate question-to-recording alignment and optionally decode each MP3 with FFmpeg."""
import argparse
import array
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FOLDER = ROOT / "public/listening"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_text(question, lines):
    part = question["part"]
    text = question["audioText"]
    if part <= 2:
        choices = [(x["id"], x["text"]) for x in question["options"]]
        if part == 1:
            assert " ".join(f"{i}. {t}" for i, t in choices) == text
        else:
            choices.insert(0, ("Q", text))
        assert [(c["speaker"], c["text"]) for c in lines] == choices
    else:
        parts = []
        previous = ""
        for line in lines:
            speaker = line["speaker"]
            if part == 3:
                assert speaker in ("M", "W")
            else:
                assert not speaker
            if speaker != previous:
                parts.append(speaker + ":")
            previous = speaker
            parts.append(line["text"])
        assert " ".join(parts).split() == text.removeprefix("Speaker: ").split()


def check_audio(path, lines):
    # Decode downmixed, gapless PCM to check actual duration and audible content per cue.
    raw = subprocess.check_output([
        "ffmpeg", "-v", "error", "-xerror", "-i", str(path), "-ac", "1",
        "-ar", "8000", "-f", "s16le", "-",
    ])
    samples = array.array("h", raw)
    assert 0 <= len(samples) / 8000 - lines[-1]["end"] < 0.8, path
    for line in lines:
        clip = samples[round(8000 * line["start"]):round(8000 * line["end"])]
        assert max(clip) - min(clip) > 1500, (path, line)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--decode", action="store_true", help="Also verify audio using FFmpeg")
    args = parser.parse_args()
    manifest = read(FOLDER / "manifest.json")
    keys = set()
    questions = []
    for part in range(1, 5):
        questions.extend(read(ROOT / f"data/ocean-part-{part}.json"))
    for q in questions:
        key = q.get("groupId") or q["id"]
        keys.add(key)
        try:
            check_text(q, manifest[key]["lines"])
        except AssertionError as exc:
            raise ValueError(f"Transcript mismatch in {q['id']}") from exc
    assert keys == manifest.keys(), keys.symmetric_difference(manifest)
    files = set()
    total = 0
    for key, item in manifest.items():
        assert re.fullmatch(r"/listening/[a-z0-9-]+\.mp3", item["src"]), key
        path = ROOT / "public" / item["src"].lstrip("/")
        assert path.is_file() and path.stat().st_size > 0 and path not in files, key
        files.add(path)
        lines = item["lines"]
        assert lines[0]["start"] == 0, key
        previous = 0
        for line in lines:
            assert previous <= line["start"] < line["end"] and line["text"].strip(), (key, line)
            previous = line["end"]
        total += len(lines)
        if args.decode:
            check_audio(path, lines)
    assert files == set(FOLDER.glob("*.mp3"))
    print(f"Verified {len(questions)} questions, {len(files)} recordings, {total} timed lines")


if __name__ == "__main__":
    main()
