"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, X } from "lucide-react";
import { definitionFor, selectedWord, tappedWord, targetFor } from "@/lib/lookup";
import "./lookup.css";

type Selection = { word: string; bounds: DOMRect };
type Meaning = Awaited<ReturnType<typeof definitionFor>>;

function Definition({ selection, close }: { selection: Selection; close: () => void }) {
  const { word, bounds } = selection;
  const panel = useRef<HTMLElement>(null);
  const [meaning, setMeaning] = useState<Meaning | "error">();

  useEffect(() => {
    let stale = false;
    definitionFor(word).then(
      (result) => {
        if (!stale) setMeaning(result);
      },
      () => {
        if (!stale) setMeaning("error");
      },
    );
    return () => {
      stale = true;
    };
  }, [word]);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const gap = 10;
    const top = bounds.top - el.offsetHeight - gap;
    const y = top >= gap ? top : bounds.bottom + gap;
    const x = bounds.left + (bounds.width - el.offsetWidth) / 2;
    el.style.left =
      Math.max(gap, Math.min(x, document.documentElement.clientWidth - el.offsetWidth - gap)) + "px";
    el.style.top = Math.max(gap, Math.min(y, window.innerHeight - el.offsetHeight - gap)) + "px";
  }, [bounds, meaning]);

  const entry = meaning && meaning !== "error" ? meaning : null;
  const headword = entry?.headword ?? word;
  return (
    <aside ref={panel} className="lookup-word" aria-label="英语查词" aria-live="polite">
      <button className="icon-btn" aria-label="关闭查词" type="button" onClick={close}>
        <X size={17} />
      </button>
      <strong lang="en">{headword}</strong>
      {entry?.phonetic && <small>/{entry.phonetic}/</small>}
      <div>
        {entry
          ? entry.definitions.map((line, i) => <p key={i}>{line}</p>)
          : meaning === undefined
            ? "正在查词…"
            : meaning === "error"
              ? "词典加载失败，请重试。"
              : "本地未收录，可查看在线词典。"}
      </div>
      <div className="lookup-source">
        <span>{entry?.source}</span>
        <a
          href={`https://wohi.applicat.cloud/results?q=${encodeURIComponent(headword)}&lang=en`}
          target="_blank"
          rel="noopener noreferrer"
        >
          详情 <ArrowUpRight size={14} />
        </a>
      </div>
    </aside>
  );
}

function LookupLayer() {
  const [selected, setSelected] = useState<Selection | undefined>();
  useEffect(() => {
    let start: { id: number; x: number; y: number } | undefined;
    let skipClick = false;
    let frame = 0;
    function outside(event: Event) {
      return !(event.target instanceof Element && event.target.closest(".lookup-word"));
    }
    function dismiss() {
      setSelected(undefined);
      cancelAnimationFrame(frame);
      start = undefined;
    }
    function down(event: PointerEvent) {
      skipClick = false;
      if (!outside(event)) return;
      dismiss();
      if (event.isPrimary && event.button === 0 && event.target instanceof Node && targetFor(event.target)) {
        start = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    }
    function up(event: PointerEvent) {
      if (start?.id !== event.pointerId || !(event.target instanceof Node)) return;
      const initial = start;
      start = undefined;
      if (event.pointerType === "mouse") {
        const selection = selectedWord();
        if (selection) {
          skipClick = true;
          setSelected(selection);
        }
      } else if (Math.hypot(initial.x - event.clientX, initial.y - event.clientY) < 9) {
        const result = tappedWord(event.clientX, event.clientY, event.target);
        if (result) {
          skipClick = true;
          setSelected(result);
        }
      }
    }
    function click(event: MouseEvent) {
      if (
        skipClick &&
        event.detail &&
        outside(event) &&
        event.target instanceof Node &&
        targetFor(event.target)
      ) {
        event.stopPropagation();
        event.preventDefault();
      }
      skipClick = false;
    }
    function key(event: KeyboardEvent) {
      if (event.key === "Escape") dismiss();
      if (event.shiftKey && event.key.startsWith("Arrow"))
        frame = requestAnimationFrame(() => setSelected(selectedWord()));
    }
    function scroll(event: Event) {
      if (outside(event)) dismiss();
    }
    const events = new AbortController();
    const options = { capture: true, signal: events.signal };
    document.addEventListener("pointerdown", down, options);
    document.addEventListener("pointerup", up, options);
    document.addEventListener("click", click, options);
    document.addEventListener("keydown", key, options);
    window.addEventListener("scroll", scroll, options);
    window.addEventListener("resize", dismiss, options);
    return () => {
      cancelAnimationFrame(frame);
      events.abort();
    };
  }, []);
  if (!selected) return null;
  return createPortal(
    <Definition key={selected.word} selection={selected} close={() => setSelected(undefined)} />,
    document.body,
  );
}

export default function Lookup({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return (
    <>
      {children}
      {enabled && <LookupLayer />}
    </>
  );
}
