import type { Question } from "@/lib/types";
import distractors from "./listening-translations.json" with { type: "json" };

export type Line = { text: string; speaker: string };
export type Track = { src: string; lines: (Line & { start: number; end: number })[] };

let index: Promise<Record<string, Track>> | undefined;

// One recording per shared conversation. A transient failure should not
// disable real audio for all subsequent questions.
export async function recording(id: string): Promise<Track | null> {
  if (!index) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    index = fetch("/listening/manifest.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Missing track index");
        return response.json();
      })
      .finally(() => window.clearTimeout(timeout));
  }
  try {
    const track = (await index)[id];
    return track?.src && track.lines?.length ? track : null;
  } catch {
    index = undefined;
    return null;
  }
}

// Preserve response order: Part 2 only stores the prompt in audioText.
export function script(q: Question): Line[] {
  const text = q.audioText?.trim() || "";
  if (q.part <= 2) {
    const choices = q.options.map((option) => ({ speaker: option.id, text: option.text }));
    return q.part === 1 ? choices : [{ speaker: "Q", text }, ...choices];
  }
  return text.split(/\s+(?=[MW]:\s)/).flatMap((turn) => {
    const speaker = turn.match(/^([MW]):\s/)?.[1] ?? "";
    const body = turn.replace(/^(?:Speaker|[MW]):\s*/, "");
    // Match the rendered tracks, keeping honorifics together.
    const sentences = body.trim().split(/(?<!M[rs]\.)(?<=[.?!])\s+(?=[A-Z])/);
    return sentences.filter(Boolean).map((sentence) => ({ speaker, text: sentence }));
  });
}

const choiceZh: Record<string, string> = distractors;

export function lineTranslations(q: Question, lines: Line[]) {
  if (q.part <= 2) {
    return lines.map((line) => {
      if (line.speaker === "Q") return q.audioTranslation || q.translation;
      return line.speaker === q.correctOptionId ? q.answerTranslation : choiceZh[line.text];
    });
  }

  // Five source transcripts merge sentences that are spoken separately.
  // Only attach translations when there is one per cue.
  const aligned = (q.audioTranslation || "")
    .replace("导航每小时于主大厅出发。", "导览团每小时从主大厅出发。")
    .replace("中午抵达，但贵三十美元。", "中午抵达。要多花三十美元。")
    .replace("移到手扶梯旁边，那里空间比较大。", "移到手扶梯旁边。那里空间比较大。")
    .replace("发现水损，替换零件", "发现水损。替换零件")
    .replace(/请按一；预约设计咨询请按二；/, "请按一。预约设计咨询请按二。")
    .replace("请勿移动它，并通过营运应用程序", "请勿移动它。请通过营运应用程序")
    .split(/(?<=[。？！])/)
    .map((sentence) => sentence.trim().replace(/^(?:男|女|播音员)：/, ""))
    .filter(Boolean);
  return aligned.length === lines.length ? aligned : [];
}

// Synthesis has no reliable time cursor. The fallback uses line-level
// seeking and suppresses late browser callbacks on cancellation.
export function speakLine(line: Line, rate: number, onEnd: () => void, onFailure: () => void) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    onFailure();
    return;
  }
  const synth = window.speechSynthesis;
  const voices = synth.getVoices().filter((voice) => /^en\b/i.test(voice.lang));
  const choice = /^[A-D]$/.test(line.speaker);
  const message = new SpeechSynthesisUtterance(choice ? `${line.speaker}. ${line.text}` : line.text);
  message.lang = "en-US";
  message.rate = rate;
  if (voices.length) {
    message.voice = voices[line.speaker === "M" || choice ? 1 : 0] ?? voices[0];
    message.lang = message.voice.lang;
  }
  message.onend = onEnd;
  message.onerror = onFailure;
  synth.speak(message);
  return () => {
    message.onend = message.onerror = null;
    synth.cancel();
  };
}
