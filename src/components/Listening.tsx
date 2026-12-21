"use client";

import Image from "next/image";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ChevronDown, Expand, Headphones, Pause, Play, RotateCcw, X } from "lucide-react";
import { lineTranslations, recording, script, speakLine, type Line, type Track } from "@/lib/speech";
import type { Question } from "@/lib/types";
import "./listening.css";

type Props = {
  question: Question;
  reveal: boolean;
  autoplay: boolean;
  onEnded?: () => void;
};

function formatTime(time: number) {
  return `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;
}

function Photo({ path }: { path: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const src = `/photos/${path.split("/").pop()}`;
  return (
    <>
      <button
        className="listen-photo"
        type="button"
        aria-label="放大照片"
        onClick={() => dialog.current?.showModal()}
      >
        <Image src={src} alt="Part 1 试题照片" width={960} height={640} loading="eager" unoptimized />
        <Expand size={18} aria-hidden />
      </button>
      <dialog
        ref={dialog}
        className="listen-lightbox"
        aria-label="试题照片"
        onClick={() => dialog.current?.close()}
      >
        <Image src={src} alt="Part 1 试题照片" width={1440} height={960} loading="eager" unoptimized />
        <button type="button" aria-label="关闭照片">
          <X size={22} aria-hidden />
        </button>
      </dialog>
    </>
  );
}

function Transcript({
  lines,
  current,
  single,
  setSingle,
  select,
  question,
}: {
  lines: Line[];
  current: number;
  single: boolean;
  setSingle: (value: boolean) => void;
  select: (index: number) => void;
  question: Question;
}) {
  const id = useId();
  const active = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(true);
  const [showing, setShowing] = useState<Record<number, boolean>>({});
  const translations = lineTranslations(question, lines);

  // Confine automatic scrolling to the transcript, keeping the choices in view.
  useEffect(() => {
    const row = active.current;
    const list = row?.parentElement;
    if (!row || !list || !expanded) return;
    if (
      row.offsetTop < list.scrollTop ||
      row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight
    ) {
      list.scrollTop = Math.max(0, row.offsetTop - 12);
    }
  }, [current, expanded]);

  return (
    <div className="listen-transcript">
      <div className="listen-transcript-header">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown size={15} aria-hidden />
          逐句精听{" "}
          <small>
            {current + 1} / {lines.length}
          </small>
        </button>
        {expanded && (
          <div role="group" aria-label="精听模式">
            <button type="button" aria-pressed={single} onClick={() => setSingle(true)}>
              单句
            </button>
            <button type="button" aria-pressed={!single} onClick={() => setSingle(false)}>
              连续
            </button>
          </div>
        )}
      </div>
      <div id={id} hidden={!expanded}>
        <div className="listen-lines">
          {lines.map(({ text, speaker }, i) => (
            <div className="listen-line" key={i} ref={i === current ? active : null}>
              <button
                type="button"
                aria-current={i === current}
                onClick={() => {
                  if (!window.getSelection()?.toString()) select(i);
                }}
              >
                <span data-speaker={speaker} data-no-lookup="">
                  {speaker === "W" ? "女" : speaker === "M" ? "男" : speaker || i + 1}
                </span>
                <span lang="en" data-lookup="">
                  {text}
                </span>
              </button>
              {translations[i] && (
                <button
                  type="button"
                  className="listen-zh"
                  data-no-lookup=""
                  aria-label={`第 ${i + 1} 句翻译`}
                  aria-expanded={!!showing[i]}
                  onClick={() => setShowing((prev) => ({ ...prev, [i]: !prev[i] }))}
                >
                  译
                </button>
              )}
              {showing[i] && <p>{translations[i]}</p>}
            </div>
          ))}
        </div>
        {!translations.length && question.audioTranslation && (
          <details className="listen-translation">
            <summary>原文翻译</summary>
            <p>{question.audioTranslation}</p>
          </details>
        )}
      </div>
    </div>
  );
}

// Like the JLPT workspace, key by the recording rather than the currently
// selected question. A Part 3/4 group shares one uninterrupted player.
export default function Listening(props: Props) {
  const [rate, setRate] = useState(1);
  const source = props.question.groupId || props.question.id;
  return <Player key={source} source={source} rate={rate} setRate={setRate} {...props} />;
}

function Player({
  question,
  source,
  rate,
  setRate,
  reveal,
  autoplay,
  onEnded,
}: Props & {
  source: string;
  rate: number;
  setRate: (value: number) => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const speaking = useRef<(() => void) | undefined>(undefined);
  const [track, setTrack] = useState<Track | null>();
  const [fallback] = useState(() => script(question));
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [singleMode, setSingleMode] = useState(false);
  const [error, setError] = useState("");
  const single = reveal && singleMode;
  const latest = useRef({ single, onEnded });
  const lines = track?.lines ?? fallback;
  const current = track
    ? Math.max(
        0,
        track.lines.findLastIndex((line) => line.start <= position),
      )
    : Math.min(lines.length - 1, position);
  const maximum = track ? duration || track.lines[track.lines.length - 1].end : lines.length - 1;

  useEffect(() => {
    latest.current = { single, onEnded };
  }, [single, onEnded]);
  useEffect(() => {
    let active = true;
    recording(source).then((result) => {
      if (active) setTrack(result);
    });
    return () => {
      active = false;
    };
  }, [source]);

  function read(index: number, speed: number) {
    speaking.current?.();
    setError("");
    setPosition(index);
    setPlaying(true);
    speaking.current = speakLine(
      fallback[index],
      speed,
      () => {
        speaking.current = undefined;
        if (!latest.current.single && index + 1 < fallback.length) {
          read(index + 1, speed);
          return;
        }
        setPlaying(false);
        if (!latest.current.single) {
          setPosition(0);
          latest.current.onEnded?.();
        }
      },
      () => {
        setPlaying(false);
        setError("设备暂时无法朗读，请检查网络或英语语音设置后重试。");
      },
    );
  }

  function play(from?: number) {
    if (track === null) {
      read(from ?? current, rate);
      return;
    }
    const player = audio.current;
    if (!player || !track) return;
    setError("");
    if (from !== undefined || player.ended) {
      player.currentTime = from ?? 0;
      setPosition(player.currentTime);
    }
    player.playbackRate = rate;
    player.play().catch((reason) => {
      if (reason.name !== "AbortError" && reason.name !== "NotSupportedError") {
        setError("浏览器已暂停播放，请点击播放继续。");
      }
    });
  }

  function pause() {
    audio.current?.pause();
    speaking.current?.();
    speaking.current = undefined;
    setPlaying(false);
  }

  function seek(value: number) {
    if (audio.current) audio.current.currentTime = value;
    else if (playing) read(value, rate);
    setPosition(value);
  }

  function changeSpeed(speed: number) {
    setRate(speed);
    if (audio.current) audio.current.playbackRate = speed;
    else if (playing) read(current, speed);
  }

  const start = useEffectEvent(() => play(0));
  useEffect(() => {
    if (!autoplay || track === undefined) return;
    const timer = window.setTimeout(start, 0);
    return () => window.clearTimeout(timer);
  }, [autoplay, track]);

  useEffect(() => {
    const player = audio.current;
    return () => {
      player?.pause();
      speaking.current?.();
    };
  }, [track]);

  // Stop a single sentence against the media clock instead of relying only
  // on the browser's low-frequency timeupdate event.
  useEffect(() => {
    const player = audio.current;
    if (!player || !track || !playing) return;
    const line = track.lines[current];
    let timer: number;
    function sync() {
      if (!player || player.paused || player.seeking) return;
      if (single && player.currentTime >= line.end) {
        player.pause();
        player.currentTime = line.start;
        setPosition(line.start);
        return;
      }
      setPosition(player.currentTime);
      const remaining = ((line.end - player.currentTime) * 1000) / player.playbackRate;
      timer = window.setTimeout(sync, single ? Math.min(140, Math.max(10, remaining)) : 100);
    }
    function resume() {
      window.clearTimeout(timer);
      sync();
    }
    timer = window.setTimeout(sync, 0);
    player.addEventListener("seeked", resume);
    player.addEventListener("ratechange", resume);
    return () => {
      window.clearTimeout(timer);
      player.removeEventListener("seeked", resume);
      player.removeEventListener("ratechange", resume);
    };
  }, [track, playing, single, current]);

  const pending = track === undefined;
  return (
    <section className="listen-panel" aria-label="听力播放器">
      {question.part === 1 && question.imagePath && <Photo path={question.imagePath} />}
      {track && (
        <audio
          ref={audio}
          src={track.src}
          preload="metadata"
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
          }}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            if (single) seek(track.lines[current].start);
            else {
              setPosition(maximum);
              onEnded?.();
            }
          }}
          onError={() => {
            setTrack(null);
            setPosition(0);
            setError("");
            setPlaying(false);
          }}
        />
      )}
      <div className="listen-controls">
        <button
          type="button"
          onClick={() => (playing ? pause() : play())}
          disabled={pending}
          className="listen-toggle"
          aria-label={playing ? "暂停" : "播放"}
        >
          {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
        </button>
        <button type="button" disabled={pending} onClick={() => play(0)} aria-label="从头播放">
          <RotateCcw size={17} />
        </button>
        <input
          aria-label={track ? "播放进度" : "朗读句子"}
          type="range"
          min="0"
          max={maximum}
          disabled={pending || maximum === 0}
          step={track ? 0.1 : 1}
          value={Math.min(position, maximum)}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <span>
          {pending
            ? "载入中"
            : track
              ? `${formatTime(position)} / ${formatTime(maximum)}`
              : `${current + 1} / ${lines.length} 句`}
        </span>
        <select
          aria-label="播放速度"
          value={rate}
          onChange={(event) => changeSpeed(Number(event.target.value))}
        >
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
            <option key={value} value={value}>
              {value}×
            </option>
          ))}
        </select>
      </div>
      {(error || track === null) && (
        <div className="listen-notice" role="status">
          <Headphones size={14} aria-hidden /> {error || "正在使用设备朗读，可按句跳转。"}
        </div>
      )}
      {reveal && !pending && (
        <Transcript
          lines={lines}
          single={single}
          setSingle={setSingleMode}
          current={current}
          select={(i) => play(track ? track.lines[i].start : i)}
          question={question}
        />
      )}
    </section>
  );
}
