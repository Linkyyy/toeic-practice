"""Build sentence-timed English MP3s from the Ocean listening scripts. See docs/voice.md."""
import argparse
import concurrent.futures
import functools
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

import numpy as np
import sherpa_onnx as sherpa

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "listening"
RATE = 24000
# Voice IDs in the Kokoro v1.0 table shipped by sherpa-onnx.
WOMEN = [3, 2, 21, 9, 22]
MEN = [16, 24, 14, 26, 13]
PRONUNCIATION = {
    "8:15": "eight fifteen", "8:30": "eight thirty", "8:45": "eight forty five",
    "10:30": "ten thirty", "5842": "five eight four two", "7615": "seven six one five",
    "482": "four eight two", "500": "five hundred", "16": "sixteen", "15": "fifteen",
    "10": "ten", "9": "nine", "5": "five", "4": "four", "2": "two", "1": "one",
    "Mr.": "Mister", "Ms.": "Miz", "ID": "I D", "CleanAir": "Clean Air",
}
LABELS = set("ABCD")


def pronounce(text):
    text = re.sub(r"([AP])\.M\.", lambda m: m[1] + " M" + ("." if m.end() == len(text) else ""), text)
    for word, spoken in PRONUNCIATION.items():
        text = re.sub(r"(?<!\w)" + re.escape(word) + r"(?!\w)", spoken, text)
    return text


def sentences(script):
    # Keep Mr. and Ms. with their names. A.M. and P.M. can end sentences.
    return re.split(r"(?<!M[rs]\.)(?<=[.?!])\s+(?=[A-Z])", script.strip())


def lines(question, index):
    part, script = question["part"], question["audioText"]
    female = question.get("audioSpeaker", "female" if index % 2 == 0 else "male") == "female"
    w, m = WOMEN[index % len(WOMEN)], MEN[(index // 2) % len(MEN)]
    one, other = (w, m) if female else (m, w)
    if part <= 2:
        if part == 2:
            yield "Q", script, one
        for opt in question["options"]:
            yield opt["id"], opt["text"], other if part == 2 else one
    elif part == 3:
        chunks = re.split(r"\b([WM]):\s+", script)
        assert not chunks[0].strip() and len(chunks) > 1
        for role, text in zip(chunks[1::2], chunks[2::2]):
            for sentence in sentences(text):
                yield role, sentence, w if role == "W" else m
    else:
        for sentence in sentences(script.removeprefix("Speaker: ")):
            yield "", sentence, one


def recordings():
    result = {}
    for part in range(1, 5):
        questions = json.loads((ROOT / f"data/ocean-part-{part}.json").read_text())
        grouped = {}
        for q in questions:
            key = q.get("groupId") or q["id"]
            assert grouped.setdefault(key, q)["audioText"] == q["audioText"]
        for i, (key, q) in enumerate(grouped.items()):
            result[key] = list(lines(q, i))
    return result


@functools.lru_cache(None)
def engine(directory):
    cfg = sherpa.OfflineTtsKokoroModelConfig(
        model=str(directory / "model.onnx"), voices=str(directory / "voices.bin"),
        tokens=str(directory / "tokens.txt"), data_dir=str(directory / "espeak-ng-data"),
        lexicon=str(directory / "lexicon-us-en.txt"), lang="en-us",
    )
    return sherpa.OfflineTts(sherpa.OfflineTtsConfig(
        model=sherpa.OfflineTtsModelConfig(kokoro=cfg, num_threads=1)
    ))


def render(text, voice, args):
    key = hashlib.sha256(f"{voice}|{text}".encode()).hexdigest()[:24]
    cache = args.cache / (key + ".npy")
    if not cache.exists():
        generated = engine(args.model).generate(text, sid=voice, speed=1.0)
        a = np.asarray(generated.samples, dtype="float32")
        assert generated.sample_rate == RATE and len(a) > 0 and np.isfinite(a).all(), text
        tmp = cache.with_suffix(f".{os.getpid()}.tmp.npy")
        np.save(tmp, a)
        tmp.replace(cache)
    a = np.load(cache)
    rms = np.sqrt(np.mean(a**2))
    if rms < 0.001:
        raise ValueError(f"No speech generated for {text}")
    return a * min(0.098 / rms, 0.94 / np.max(np.abs(a)))


def build(task):
    key, cues, args = task
    filename = key.split(":")[-1].lower() + ".mp3"
    audio = []
    timing = []
    cursor = 0
    for role, text, voice in cues:
        start = cursor
        if role in LABELS:
            # Keep one clear announcer for all four labels in the same recording.
            announcer = 16 if voice in WOMEN else 3
            audio.extend([render(role + ".", announcer, args), np.zeros(4800, dtype="float32")])
        audio.append(render(pronounce(text), voice, args))
        cursor = sum(map(len, audio))
        timing.append(dict(start=round(start / RATE, 3), end=round(cursor / RATE, 3),
                           text=text, speaker=role))
        gap = 14400 if role in LABELS or role == "Q" else 7200
        audio.append(np.zeros(gap, dtype="float32"))
        cursor += gap
    tmp = OUT / ("." + filename)
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
        "-i", "-", "-codec:a", "libmp3lame", "-b:a", "64k", "-threads", "1", str(tmp)
    ], check=True, input=np.concatenate(audio).tobytes())
    tmp.replace(OUT / filename)
    return key, {"src": "/listening/" + filename, "lines": timing}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("--cache", type=Path, required=True)
    parser.add_argument("--jobs", default=2, type=int)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(exist_ok=True, parents=True)
    items = recordings()
    assert len(items) == 190
    manifest = {}
    with concurrent.futures.ProcessPoolExecutor(max_workers=args.jobs) as pool:
        tasks = [(k, rows, args) for k, rows in items.items()]
        for k, recording in pool.map(build, tasks):
            manifest[k] = recording
            print(f"{len(manifest)} / {len(items)} {k} {recording['lines'][-1]['end']}s", flush=True)
    tmp = OUT / ".manifest.tmp"
    tmp.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    tmp.replace(OUT / "manifest.json")


if __name__ == "__main__":
    main()
