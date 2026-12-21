"""Build the review lookup subset from MIT-licensed ECDICT.

Download ecdict.csv from https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a
then run python3 scripts/lookup.py /path/to/ecdict.csv. See licenses/ECDICT.txt.
Only the CSV's own definitions and inflection metadata are used.
"""
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
digest = hashlib.sha256(source.read_bytes()).hexdigest()
if digest != "d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc":
    raise ValueError("Expected the pinned ECDICT revision. Check the ecdict.csv download.")

terms = set()
for file in sorted((root / "data").glob("*.json")):
    for question in json.loads(file.read_text(encoding="utf-8")):
        texts = [question.get(k, "") for k in ("prompt", "passage", "audioText", "vocabulary")]
        texts.extend(opt["text"] for opt in question["options"])
        texts.extend(question["explanation"])
        for text in texts:
            for term in re.findall(r"[a-z]+(?:'[a-z]+)*", text.lower().replace("’", "'")):
                terms.add(term)
                if term.endswith("'s"):
                    terms.add(term[:-2])

# Include a base form even when it never appears on its own in the exercises.
lemmas = {}
with source.open(encoding="utf-8", newline="") as f:
    for row in csv.DictReader(f):
        word = row["word"].lower()
        if word not in terms:
            continue
        for value in row["exchange"].split("/"):
            if value.startswith("0:") and value[2:] != word:
                lemmas[word] = value[2:]
wanted = terms | set(lemmas.values())
entries = {}
with source.open(encoding="utf-8", newline="") as f:
    for row in csv.DictReader(f):
        word = row["word"].lower()
        if word not in wanted or (word in entries and row["word"] != word):
            continue
        definitions = [line.strip() for line in row["translation"].split(r"\n") if line.strip()]
        if definitions:
            entries[word] = [row["phonetic"], [d for d in definitions if not d.startswith("[")][:4] or definitions[:2]]

# Preserve distinct meanings for independently defined inflections such as "provided".
result = {}
for word in sorted(terms):
    entry = entries.get(word)
    base = lemmas.get(word)
    if base in entries and (not entry or not entry[0] or re.search(r"的(复数|过去|现在分词|第三人称)", entry[1][0])):
        result[base] = entries[base]
        result[word] = base
    elif entry:
        result[word] = entry

(root / "public" / "lookup.json").write_text(
    json.dumps(result, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8"
)
print(f"{len(terms & result.keys())} of {len(terms)} unique word forms indexed, including names and abbreviations.")
