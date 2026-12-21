"use client";
import { useState, useRef, useEffect, useEffectEvent, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid2X2,
  RotateCcw,
  Settings2,
  Star,
  X,
} from "lucide-react";
import { byId, bank, displayOptions, letter, partNames, groupOf } from "@/lib/bank";
import { answered, score, formatClock, startReading, submit, toggle, expire, accuracy } from "@/lib/study";
import type { Question, StudyState, Session, Choice } from "@/lib/types";
import { useQuestionSwipe } from "@/lib/use-question-swipe";
import { useQuestionKeyboard } from "@/lib/use-question-keyboard";
import { Dialog } from "./Dialog";
import Listening from "./Listening";
import Lookup from "./Lookup";
import { PenButton, PenSurface, PenProvider } from "./Pen";
import "./exercise.css";

type Props = {
  session: Session;
  update: (next: Session) => void;
  state: StudyState;
  save: (next: StudyState) => void;
  initialIndex: number;
  settings: () => void;
  showResult: () => void;
};
const getAnswer = (q: Question) => q.options.find((o) => o.id === q.correctOptionId)!.text;

function AnswerSheet({
  s,
  current,
  jump,
  from = 0,
  to = s.ids.length,
}: {
  s: Session;
  current?: number;
  jump: (index: number) => void;
  from?: number;
  to?: number;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (current === undefined) return;
    const task = requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(task);
  }, [current]);
  return (
    <div className="answer-grid">
      {s.ids.slice(from, to).map((id, i) => {
        const index = i + from;
        const q = byId[id],
          show = s.finished || (s.mode === "practice" && s.checked[id]);
        const status =
          show && s.answers[id]
            ? s.answers[id] === q.correctOptionId
              ? "right"
              : "wrong"
            : s.answers[id]
              ? "picked"
              : "";
        return (
          <div className="answer-cell" key={id}>
            {(index === from || q.part !== byId[s.ids[index - 1]].part) && (
              <h4>
                Part {q.part} · {partNames[q.part]}
              </h4>
            )}
            <button
              className={status}
              aria-current={index === current ? "step" : undefined}
              ref={index === current ? ref : null}
              onClick={() => jump(index)}
              aria-label={"第 " + (index + 1) + " 题" + (s.marked.includes(id) ? " 已标记" : "")}
            >
              {index + 1}
              {s.marked.includes(id) && <i />}
            </button>
          </div>
        );
      })}
    </div>
  );
}
function DocumentText({ q, s, reveal }: { q: Question; s: Session; reveal: boolean }) {
  const related = bank.filter((item) => item.groupId === q.groupId);
  let blank = 0;
  function fill(text: string) {
    if (q.part !== 6) return text;
    return text.split(/(\{\{\d+\}\}|(?:\(\d+\)\s*)?_{2,})/g).map((token, i) => {
      if (!(i % 2)) return token;
      const n = token.match(/\d+/)?.[0];
      const source = q.materialPerQuestion
        ? q
        : token.startsWith("{{")
          ? related.find((item) => item.sourceQuestionNumber === Number(n))
          : related[n ? Number(n) - 1 : blank];
      blank++;
      if (!source) return token;
      const index = s.ids.indexOf(source.id);
      const visible = !!s.finished || (s.mode === "practice" && s.checked[source.id] && reveal);
      return (
        <mark key={i} className={source.id === q.id ? "blank-active" : ""}>
          {visible
            ? getAnswer(source)
            : "(" + (source.sourceQuestionNumber ?? n ?? (index >= 0 ? index + 1 : blank)) + ") _____"}
        </mark>
      );
    });
  }
  return (
    <div className="document-body" data-lookup>
      {q.passages
        ? q.passages.map((p, i) => (
            <section key={i}>
              {p.label && <h4>{p.label}</h4>}
              {fill(p.content)}
            </section>
          ))
        : fill(q.passage || "")}
    </div>
  );
}
function Explanation({ q, s }: { q: Question; s: Session }) {
  const a = s.answers[q.id],
    right = a === q.correctOptionId;
  const complete = q.part === 5 ? q.prompt.replace(/_{2,}/, getAnswer(q)) : null;
  return (
    <div className="explain">
      <h3 className={!a ? "" : right ? "ok" : "miss"}>
        {!a ? (
          "未作答"
        ) : right ? (
          <>
            <Check size={19} />
            回答正确
          </>
        ) : (
          <>
            <X size={19} />
            回答错误
          </>
        )}
        <span>
          正确答案 {letter(q, s, q.correctOptionId)}
          {!right && a ? " · 你的选择 " + letter(q, s, a) : ""}
        </span>
      </h3>
      {complete && (
        <p data-lookup lang="en">
          {complete}
        </p>
      )}
      {q.vocabulary && (
        <p>
          <b>{q.vocabulary}</b>　{q.vocabularyZh}
        </p>
      )}
      {q.translation && <p>{q.translation}</p>}
      {q.answerTranslation && q.part > 2 && <p>{q.answerTranslation}</p>}
      <h4>答案解析</h4>
      {q.explanation.map((t, i) => (
        <p key={i}>{t}</p>
      ))}
      {q.evidence && <blockquote data-lookup>{q.evidence}</blockquote>}
    </div>
  );
}

export default function Exercise({
  session: s,
  update,
  state,
  save,
  settings,
  initialIndex,
  showResult,
}: Props) {
  const [reviewIndex, setReviewIndex] = useState(
    Number.isInteger(initialIndex) && initialIndex >= 0 && initialIndex < s.ids.length ? initialIndex : 0,
  );
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [hideMaterial, setHideMaterial] = useState(false);
  const [readerHeight, setReaderHeight] = useState(42);
  const drag = useRef<{ start: number; height: number } | null>(null);
  const ref = useRef<HTMLElement>(null);
  const [last, setLast] = useState(now);
  const prefs = state.settings;
  const review = Boolean(s.finished);
  const index = review ? reviewIndex : s.index;
  const id = s.ids[index],
    q = byId[id],
    answer = s.answers[id];
  const reveal = review || Boolean(s.mode === "practice" && s.checked[id]);
  const from = !review && s.split && s.readingStarted ? s.split : 0;
  const listeningOnly = !review && !!s.split && !s.readingStarted;
  const to = listeningOnly ? s.split! : s.ids.length;
  const rows = s.ids.slice(from, to);
  const done = rows.filter((key) => answered(s, key)).length;
  const siblings = q.groupId
    ? s.ids.map((key, i) => (byId[key].groupId === q.groupId ? i : -1)).filter((i) => i >= 0)
    : [];
  const options = displayOptions(q, s);
  const onClock = useEffectEvent(() => {
    const time = Date.now();
    const next = expire(s, time);
    if (next !== s) {
      update(next);
      setConfirm(false);
      setSheet(false);
      return;
    }
    setNow(time);
    if (!s.limit && !document.hidden) {
      const extra = Math.floor((time - last) / 1000);
      if (extra >= 10) {
        setLast(time);
        update({ ...s, elapsed: s.elapsed + extra });
      }
    } else setLast(time);
  });
  useEffect(() => {
    if (review) return;
    const timer = setInterval(() => onClock(), 1000);
    return () => clearInterval(timer);
  }, [review]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2400);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [index]);
  function move(target: number) {
    if (target < from || target >= to) return;
    setToast("");
    setSheet(false);
    if (groupOf(byId[s.ids[target]]) !== groupOf(q)) setHideMaterial(false);
    if (review) setReviewIndex(target);
    else update({ ...s, index: target });
  }
  function navigate(d: -1 | 1) {
    move(index + d);
  }
  function select(a: Choice) {
    if (reveal) return;
    update({ ...s, answers: { ...s.answers, [id]: a } });
  }
  function advance(time = now) {
    if (!reveal && s.mode === "practice" && answer) {
      update({ ...s, checked: { ...s.checked, [id]: time } });
      if (q.part <= 4)
        setToast(
          (answer === q.correctOptionId ? "回答正确" : "回答错误") +
            " · 正确答案 " +
            letter(q, s, q.correctOptionId),
        );
    } else if (index < to - 1) navigate(1);
    else if (review) showResult();
    else setConfirm(true);
  }
  function finish() {
    const time = Date.now();
    setNow(time);
    const elapsed = s.elapsed + (s.limit ? 0 : Math.max(0, Math.floor((time - last) / 1000)));
    const next = listeningOnly ? startReading(s, time) : submit({ ...s, elapsed }, time);
    update(next);
    setConfirm(false);
    setSheet(false);
    setToast("");
    if (listeningOnly) setToast("听力已提交，已进入阅读部分");
    else window.scrollTo(0, 0);
  }
  const swipe = useQuestionSwipe(navigate, prefs.swipe);
  useQuestionKeyboard({
    enabled: !sheet && !confirm,
    anchorRef: ref,
    onSelect: (i) => {
      if (options[i]) select(options[i].id);
    },
    onNavigate: navigate,
    onAdvance: () => advance(),
  });
  const remaining = s.deadline ? Math.max(0, Math.ceil((s.deadline - now) / 1000)) : 0;
  const sinceTick = Math.max(0, Math.floor((now - last) / 1000));
  const favorite = state.favorites.includes(id);
  const endText = listeningOnly ? "提交听力" : s.mode === "exam" ? "交卷" : "结束练习";
  const isLast = index === to - 1;
  const hasMaterial = !!q.passage;
  return (
    <PenProvider>
      <Lookup enabled={reveal && prefs.lookup}>
        <div
          className="exercise"
          style={
            { "--font-q": prefs.fontSize + "px", "--reader-height": readerHeight + "dvh" } as CSSProperties
          }
        >
          <div className="exercise-bar">
            <div className="exercise-flex">
              <a href={review ? "#result/" + s.id : "#home"}>
                <ArrowLeft size={18} />
                {review ? "返回结果" : "首页"}
              </a>
              <strong>{s.title}</strong>
              {!review && (
                <span className={s.deadline && remaining < 300 ? "miss" : ""}>
                  <Clock size={15} />
                  {formatClock(s.deadline ? remaining : s.elapsed + sinceTick)}
                </span>
              )}
              <button className="icon-btn" onClick={settings} aria-label="设置">
                <Settings2 size={19} />
              </button>
              {!review && (
                <button className="btn finish-button" onClick={() => setConfirm(true)}>
                  {endText}
                </button>
              )}
            </div>
            <div className="bar-track">
              <i style={{ width: (review ? (index + 1) / s.ids.length : done / rows.length) * 100 + "%" }} />
            </div>
          </div>
          <div className={"exercise-layout" + (hasMaterial ? " has-document" : "")}>
            {!hasMaterial && (
              <aside className="panel desk-sheet">
                <div className="question-head">
                  <h3>答题卡</h3>
                  <small>
                    {done} / {rows.length}
                  </small>
                </div>
                <AnswerSheet s={s} current={index} jump={move} from={from} to={to} />
              </aside>
            )}
            {hasMaterial && (
              <aside
                className={"panel document" + (hideMaterial ? " folded" : "")}
                key={q.materialPerQuestion ? id : q.groupId}
              >
                <div className="question-head">
                  <h3>{q.part === 6 ? "段落填空" : "阅读材料"}</h3>
                  <div className="sibling-row">
                    {siblings.map((i) => (
                      <button key={i} className={i === index ? "chosen" : ""} onClick={() => move(i)}>
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <button className="fold-btn" onClick={() => setHideMaterial(!hideMaterial)}>
                    {hideMaterial ? "展开" : "收起"}
                  </button>
                </div>
                <div className="doc-scroll">
                  <PenSurface id={s.id + ":" + (q.materialPerQuestion ? q.id : groupOf(q)) + "-text"}>
                    <DocumentText q={q} s={s} reveal={reveal} />
                  </PenSurface>
                </div>
                {!hideMaterial && (
                  <div
                    role="slider"
                    aria-label="调整阅读区高度"
                    aria-valuemin={18}
                    aria-valuemax={72}
                    aria-valuenow={readerHeight}
                    tabIndex={0}
                    className="reader-grip"
                    onPointerDown={(event) => {
                      event.currentTarget.setPointerCapture(event.pointerId);
                      drag.current = { start: event.clientY, height: readerHeight };
                    }}
                    onPointerMove={(event) => {
                      if (!drag.current) return;
                      const height = Math.round(
                        drag.current.height +
                          ((event.clientY - drag.current.start) * 100) / window.innerHeight,
                      );
                      setReaderHeight(Math.min(72, Math.max(18, height)));
                    }}
                    onLostPointerCapture={() => {
                      drag.current = null;
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                        event.preventDefault();
                        setReaderHeight(
                          Math.min(72, Math.max(18, readerHeight + (event.key === "ArrowDown" ? 5 : -5))),
                        );
                      }
                    }}
                  />
                )}
              </aside>
            )}
            <section className="panel question-pane" ref={ref} {...swipe}>
              <div className="question-head">
                <div className="question-number">
                  <span className="part-pill">Part {q.part}</span>
                  <strong>第 {index + 1} 题</strong>
                  {q.sourceQuestionNumber && <small>原题 {q.sourceQuestionNumber}</small>}
                </div>
                <div className="question-tools">
                  {prefs.pen && <PenButton />}
                  {!review && (
                    <button
                      aria-label="标记题目"
                      aria-pressed={s.marked.includes(id)}
                      className="icon-btn"
                      onClick={() => update({ ...s, marked: toggle(s.marked, id) })}
                    >
                      <Flag size={18} />
                    </button>
                  )}
                  <button
                    className="icon-btn"
                    aria-label="收藏题目"
                    aria-pressed={favorite}
                    onClick={() => save({ ...state, favorites: toggle(state.favorites, id) })}
                  >
                    <Star size={20} />
                  </button>
                </div>
              </div>
              {q.part <= 4 && (
                <>
                  {siblings.length > 1 && (
                    <div className="sibling-row">
                      <small>同一录音</small>
                      {siblings.map((i) => (
                        <button key={i} className={i === index ? "chosen" : ""} onClick={() => move(i)}>
                          {i + 1}
                        </button>
                      ))}
                    </div>
                  )}
                  <Listening question={q} reveal={reveal} autoplay={prefs.autoplay && !review} />
                </>
              )}
              <PenSurface id={s.id + ":" + id}>
                {q.context && <p className="context">{q.context}</p>}
                <p className="question-prompt" data-lookup lang="en">
                  {q.prompt}
                </p>
                <div className={"options" + (q.part < 3 && !reveal ? " compact-options" : "")}>
                  {options.map((option, i) => {
                    const selected = answer === option.id;
                    const correct = q.correctOptionId === option.id;
                    const color = reveal
                      ? correct
                        ? "right"
                        : selected
                          ? "wrong"
                          : ""
                      : selected
                        ? "picked"
                        : "";
                    return (
                      <button
                        className={"answer-option " + color}
                        key={option.id}
                        aria-pressed={selected}
                        aria-disabled={reveal}
                        onClick={(e) => {
                          select(option.id);
                          if (e.detail) e.currentTarget.blur();
                        }}
                      >
                        <b>{"ABCD"[i]}</b>
                        {(q.part >= 3 || reveal) && (
                          <span data-lookup lang="en">
                            {option.text}
                          </span>
                        )}
                        {reveal && (correct ? <Check size={20} /> : selected ? <X size={20} /> : null)}
                      </button>
                    );
                  })}
                </div>
              </PenSurface>
              {reveal && <Explanation q={q} s={s} />}
              <div className="exercise-actions">
                <button className="btn" onClick={() => navigate(-1)} disabled={index === from}>
                  <ChevronLeft size={17} />
                  上一题
                </button>
                <button className="btn primary" onClick={() => advance()}>
                  {s.mode === "practice" && !reveal && answer
                    ? "提交答案"
                    : isLast
                      ? review
                        ? "查看结果"
                        : endText
                      : !reveal && !answer
                        ? "跳过"
                        : "下一题"}
                  <ChevronRight size={17} />
                </button>
              </div>
              <button className="sheet-trigger" onClick={() => setSheet(true)}>
                <Grid2X2 size={17} />
                答题卡 · {done}/{rows.length}
                <ChevronRight size={15} />
              </button>
            </section>
          </div>
          {sheet && (
            <Dialog title={"答题卡 · " + done + "/" + rows.length} close={() => setSheet(false)}>
              <AnswerSheet s={s} current={index} from={from} to={to} jump={move} />
            </Dialog>
          )}
          {confirm && !review && (
            <Dialog title={endText + "？"} close={() => setConfirm(false)}>
              <div className="form-stack">
                <p>
                  已作答 {done} / {rows.length} 题。{done < rows.length && "未提交的题目按未作答处理。"}
                </p>
                {listeningOnly && <p>提交后将直接进入阅读部分，不能返回修改听力答案。</p>}
                <button className="btn primary" onClick={finish}>
                  确认{endText}
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setConfirm(false);
                    setSheet(true);
                  }}
                >
                  检查答题卡
                </button>
              </div>
            </Dialog>
          )}
          {toast && (
            <div role="status" className="answer-toast">
              {toast}
            </div>
          )}
        </div>
      </Lookup>
    </PenProvider>
  );
}

export function Results({
  session: s,
  review,
  retry,
}: {
  session: Session;
  review: (index: number) => void;
  retry: (rows: Question[], title: string) => void;
}) {
  const { correct, wrong, blank } = score(s);
  const missed = s.ids.map((k) => byId[k]).filter((q) => s.answers[q.id] !== q.correctOptionId);
  const percent = accuracy(correct, s.ids.length);
  const sections = (["listening", "reading"] as const)
    .map((section) => {
      const ids = s.ids.filter((id) => byId[id].section === section);
      const hits = ids.filter((id) => s.answers[id] === byId[id].correctOptionId).length;
      return { section, hits, total: ids.length, estimate: 5 + Math.round(hits * 0.98) * 5 };
    })
    .filter((x) => x.total);
  const mock = /^(整卷|阅读|听力)模拟卷 /.test(s.title) && sections.every((sec) => sec.total === 100);
  return (
    <div className="wrap result-wrap">
      <div className="result-bar">
        <a href="#home">
          <ArrowLeft size={17} />
          首页
        </a>
        <a href="#history">
          学习记录
          <ArrowRight size={17} />
        </a>
      </div>
      <section className="panel summary">
        <div className="result-overview">
          <div
            className="ring"
            style={{ background: "conic-gradient(var(--primary) " + percent + "%, var(--soft) 0)" }}
          >
            <div>
              <strong>{percent}%</strong>得分率
            </div>
          </div>
          <div>
            <small>
              {s.mode === "exam" ? "考试完成" : "练习完成"} · 用时 {formatClock(s.elapsed)}
            </small>
            <h1>{s.title}</h1>
            <p>
              <b className="ok">答对 {correct}</b>　<b className="miss">答错 {wrong}</b>　未答 {blank}
            </p>
            {mock && (
              <div className="estimation">
                估分{" "}
                <b>
                  {sections.reduce((n, a) => n + a.estimate, 0)} / {sections.length * 495}
                </b>{" "}
                · 按答对比例线性估算，仅供练习参考
              </div>
            )}
          </div>
        </div>
        <div className="result-actions">
          <button className="btn primary" onClick={() => review(0)}>
            查看解析
            <ArrowRight size={16} />
          </button>
          {missed.length > 0 && (
            <button className="btn" onClick={() => retry(missed, "错题与未答重练")}>
              <RotateCcw size={16} />
              重练 {missed.length} 题
            </button>
          )}
        </div>
      </section>
      <section className="panel result-sheet">
        <h2>答题卡</h2>
        <p className="muted">点击题号查看答案和解析</p>
        <AnswerSheet s={s} jump={review} />
      </section>
    </div>
  );
}
