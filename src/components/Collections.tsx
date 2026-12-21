"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  Clock3,
  Layers,
  ListChecks,
  Play,
  RotateCw,
  Search,
  Shuffle,
  Star,
  Volume2,
} from "lucide-react";
import { byId, byMaterial, drill, partNames, parts, shuffle, vocabulary } from "@/lib/bank";
import { toggle, type Stats } from "@/lib/study";
import type { Question, StudyState } from "@/lib/types";
import { useQuestionSwipe } from "@/lib/use-question-swipe";
import "./collections.css";

const tabs = { favorites: "收藏", wrong: "错题本", due: "待复习" };
type Tab = keyof typeof tabs;
type Props = {
  state: StudyState;
  update: (next: StudyState) => void;
  start: (rows: Question[], title: string) => void;
  stats: Stats;
  initialTab: Tab | "words";
};
const pageSize = 10;
const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });

function Favorite({ state, update, id }: Pick<Props, "state" | "update"> & { id: string }) {
  const on = state.favorites.includes(id);
  return (
    <button
      className="icon-btn tc-star"
      aria-label={on ? "取消收藏" : "收藏题目"}
      aria-pressed={on}
      onClick={() => update({ ...state, favorites: toggle(state.favorites, id) })}
    >
      <Star size={18} fill={on ? "currentColor" : "none"} />
    </button>
  );
}

function sourceText(q: Question) {
  if (q.source === "quest") return "商务词汇";
  if (q.paperId) return "模拟卷 " + q.paperId.split("-").pop() + " · 第 " + q.sourceQuestionNumber + " 题";
  return "专项 " + q.id.slice(q.id.indexOf(":") + 1);
}

function SearchBox({
  value,
  change,
  placeholder,
}: {
  value: string;
  change: (s: string) => void;
  placeholder: string;
}) {
  return (
    <label className="tc-search">
      <Search size={17} aria-hidden />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}

function Lists({ state, update, start, stats, initialTab: tab }: Props & { initialTab: Tab }) {
  const [now, setNow] = useState(Date.now);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [part, setPart] = useState("");
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState(tab === "favorites" ? "saved" : tab);
  const [seed, setSeed] = useState(1);
  const [limit, setLimit] = useState(0);
  const [selection, setSelection] = useState<string[] | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const mastered = new Set(state.mastered);
  const wrong = Array.from(stats.keys()).filter((id) => stats.get(id)!.wrong > 0);
  const lists = {
    favorites: state.favorites,
    wrong,
    due: wrong.filter((id) => !mastered.has(id) && stats.get(id)!.due <= now),
  };
  const query = keyword.trim().toLowerCase();
  const results = lists[tab]
    .map((id) => byId[id])
    .filter((q) => {
      if (part && q.part !== Number(part)) return false;
      if (status && (status === "mastered") !== mastered.has(q.id)) return false;
      return (
        !query ||
        [sourceText(q), q.prompt, q.vocabulary, q.passage, q.audioText, ...q.options.map((o) => o.text)].some(
          (s) => s?.toLowerCase().includes(query),
        )
      );
    });
  if (order === "wrong" || order === "recent" || order === "due") {
    results.sort((a, b) => {
      const x = stats.get(a.id),
        y = stats.get(b.id);
      if (order === "due") return x!.due - y!.due;
      if (order === "wrong" && (x?.wrong || 0) !== (y?.wrong || 0)) return (y?.wrong || 0) - (x?.wrong || 0);
      return (y?.latest || 0) - (x?.latest || 0);
    });
  } else if (order === "part") results.sort((a, b) => a.part - b.part);
  const rows = order === "random" ? shuffle(results, seed) : results;
  const chosen = new Set(selection);
  const pool = selection ? rows.filter((q) => chosen.has(q.id)) : rows;
  const practice = drill(byMaterial(pool), selection || !limit ? pool.length : limit, seed, false);
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.min(page, pages) || 1;
  const visible = rows.slice((current - 1) * pageSize, current * pageSize);

  function filterChanged() {
    setPage(1);
    setLimit(0);
    setSelection(null);
  }
  function go(next: number) {
    setPage(next);
    top.current?.scrollIntoView({ block: "start" });
  }

  const empty = {
    favorites: "点击题目旁的星标，就能在这里找到它。",
    wrong: "答错的题目会自动收录在这里。",
    due: "暂无到期的错题。",
  };
  return (
    <section className="tc-lists" aria-label="收藏与复习">
      <nav className="tc-tabs" aria-label="题集">
        {(Object.keys(tabs) as Tab[]).map((k) => (
          <a key={k} href={"#" + k} aria-current={tab === k ? "page" : undefined}>
            {tabs[k]} <span>{lists[k].length}</span>
          </a>
        ))}
      </nav>
      <div className="panel tc-list-panel" ref={top}>
        {!!lists[tab].length && (
          <>
            <div className="tc-filters">
              <SearchBox
                value={keyword}
                change={(s) => {
                  setKeyword(s);
                  filterChanged();
                }}
                placeholder="搜索题干、选项或题号"
              />
              <select
                aria-label="筛选题型"
                value={part}
                onChange={(e) => {
                  setPart(e.target.value);
                  filterChanged();
                }}
              >
                <option value="">全部题型</option>
                {parts.map((p) => (
                  <option key={p} value={p}>
                    Part {p} · {partNames[p]}
                  </option>
                ))}
              </select>
              <select
                aria-label="排序"
                value={order}
                onChange={(e) => {
                  setOrder(e.target.value);
                  setSeed(Date.now());
                  setPage(1);
                }}
              >
                {tab === "favorites" && <option value="saved">最近收藏</option>}
                {tab === "due" && <option value="due">最早到期</option>}
                <option value="wrong">错误最多</option>
                <option value="recent">最近作答</option>
                <option value="part">题型顺序</option>
                <option value="random">随机顺序</option>
              </select>
              {tab === "wrong" && (
                <select
                  aria-label="掌握状态"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    filterChanged();
                  }}
                >
                  <option value="">全部状态</option>
                  <option value="pending">未掌握</option>
                  <option value="mastered">已掌握</option>
                </select>
              )}
            </div>
            {!!rows.length && (
              <div className="tc-tools">
                <button className="tc-link" onClick={() => setSelection(selection ? null : [])}>
                  <ListChecks size={18} />
                  {selection ? "取消多选" : "多选"}
                </button>
                {selection ? (
                  <button
                    className="tc-link"
                    onClick={() => setSelection(pool.length === rows.length ? [] : rows.map((q) => q.id))}
                  >
                    {pool.length === rows.length ? "取消全选" : "全选结果"}
                  </button>
                ) : (
                  <span className="muted">共 {rows.length} 题</span>
                )}
                {order === "random" && (
                  <button
                    className="icon-btn"
                    aria-label="重新打乱"
                    onClick={() => {
                      setSeed(Date.now());
                      setPage(1);
                    }}
                  >
                    <Shuffle size={17} />
                  </button>
                )}
                <div className="tc-run">
                  {rows.length > 10 && !selection && (
                    <select
                      aria-label="练习题量，保留同组题目"
                      value={limit}
                      onChange={(e) => setLimit(Number(e.target.value))}
                    >
                      <option value={0}>全部</option>
                      {[10, 20, 30]
                        .filter((n) => n < rows.length)
                        .map((n) => (
                          <option key={n} value={n}>
                            约 {n} 题
                          </option>
                        ))}
                    </select>
                  )}
                  <button
                    className="btn primary"
                    disabled={!practice.length}
                    onClick={() => start(practice, tabs[tab] + "练习")}
                  >
                    <Play size={15} />
                    练习 {practice.length} 题
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        {!rows.length && (
          <div className="tc-empty">
            {tab === "due" ? <Clock3 /> : tab === "wrong" ? <ListChecks /> : <Star />}
            <strong>{lists[tab].length ? "没有符合条件的题目" : empty[tab]}</strong>
            {!!lists[tab].length && (
              <button
                className="btn"
                onClick={() => {
                  setKeyword("");
                  setPart("");
                  setStatus("");
                  filterChanged();
                }}
              >
                清除筛选
              </button>
            )}
          </div>
        )}
        {visible.map((q) => {
          const stat = stats.get(q.id);
          const known = mastered.has(q.id);
          const selected = chosen.has(q.id);
          return (
            <article className="tc-entry" key={q.id}>
              <button
                className="tc-summary"
                aria-pressed={selection ? selected : undefined}
                onClick={() =>
                  selection
                    ? setSelection(toggle(selection, q.id))
                    : start([q], tabs[tab] + " · " + partNames[q.part])
                }
              >
                {selection && <span className="tc-tick">{selected && <Check size={14} />}</span>}
                {q.imagePath && (
                  <Image
                    className="tc-photo"
                    unoptimized
                    width={84}
                    height={64}
                    alt=""
                    src={"/photos/" + q.imagePath.split("/").pop()}
                  />
                )}
                <span className="tc-info">
                  <span className="tc-meta">
                    <b>Part {q.part}</b>
                    {sourceText(q)}
                    {!!stat?.wrong && <span className="tc-error">错 {stat.wrong} 次</span>}
                  </span>
                  <span lang="en" className="tc-prompt">
                    {q.part === 2 ? q.audioText : q.prompt}
                  </span>
                  {tab !== "favorites" && stat && (
                    <span className="tc-date">
                      {known ? "已掌握" : stat.due <= now ? "已到期" : shortDate(stat.due) + " 复习"} ·
                      上次作答 {shortDate(stat.latest)}
                    </span>
                  )}
                </span>
              </button>
              {!selection && (
                <div className="tc-actions">
                  {tab !== "favorites" && (
                    <button
                      className="icon-btn tc-mastery"
                      aria-pressed={known}
                      title={known ? "取消掌握" : "标为已掌握"}
                      aria-label={known ? "取消掌握" : "标为已掌握"}
                      onClick={() => update({ ...state, mastered: toggle(state.mastered, q.id) })}
                    >
                      {known ? <CircleCheck size={20} /> : <CircleDashed size={20} />}
                    </button>
                  )}
                  <Favorite state={state} update={update} id={q.id} />
                </div>
              )}
            </article>
          );
        })}
        {pages > 1 && (
          <div className="tc-pages">
            <button
              className="icon-btn"
              aria-label="上一页"
              disabled={current <= 1}
              onClick={() => go(current - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <select aria-label="跳转页码" value={current} onChange={(e) => go(Number(e.target.value))}>
              {Array.from({ length: pages }, (_, n) => (
                <option key={n} value={n + 1}>
                  {n + 1} / {pages}
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              aria-label="下一页"
              disabled={current === pages}
              onClick={() => go(current + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function Words({ state, update, start }: Props) {
  const [filter, setFilter] = useState("全部");
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [seed, setSeed] = useState(0);
  const [revealed, setRevealed] = useState("");
  const [voiceError, setVoiceError] = useState(false);
  const known = new Set(state.knownWords);
  const rows = (seed ? shuffle(vocabulary, seed) : vocabulary).filter(
    (q) =>
      (filter === "全部" || (filter === "已掌握") === known.has(q.id)) &&
      (q.vocabulary + " " + q.vocabularyZh).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const current = Math.max(0, Math.min(index, rows.length - 1));
  const q = rows[current];
  const show = q && revealed === q.id;
  function go(n: number) {
    setRevealed("");
    setIndex(n);
  }
  const swipe = useQuestionSwipe((step) => {
    if (rows[current + step]) go(current + step);
  }, state.settings.swipe);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  function speak() {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(q.vocabulary);
      utterance.lang = "en-US";
      utterance.onerror = (e) => {
        if (!["canceled", "interrupted"].includes(e.error)) setVoiceError(true);
      };
      window.speechSynthesis.speak(utterance);
      setVoiceError(false);
    } catch {
      setVoiceError(true);
    }
  }
  const answer = q?.options.find((o) => o.id === q.correctOptionId);
  const example = q?.prompt.split(/_{2,}/);
  return (
    <section className="tc-words" aria-label="商务词汇">
      <div className="tc-word-title">
        <h1>
          <Layers size={24} />
          商务词汇
        </h1>
        <span>
          已掌握 <strong>{known.size}</strong> / {vocabulary.length}
        </span>
      </div>
      <progress value={known.size} max={vocabulary.length} aria-label="词汇掌握进度" />
      <div className="tc-word-tools">
        <div className="segmented">
          {["全部", "未掌握", "已掌握"].map((k) => (
            <button
              key={k}
              className={k === filter ? "active" : ""}
              aria-pressed={k === filter}
              onClick={() => {
                setFilter(k);
                go(0);
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <SearchBox
          value={query}
          change={(s) => {
            setQuery(s);
            go(0);
          }}
          placeholder="搜索单词或释义"
        />
      </div>
      {q ? (
        <>
          <div className="tc-card panel" {...swipe}>
            <div className="tc-card-top">
              <span className="muted">
                {current + 1} / {rows.length}
              </span>
              <button
                className="icon-btn"
                aria-label="随机排序"
                aria-pressed={!!seed}
                onClick={() => {
                  setSeed(seed ? 0 : Date.now());
                  go(0);
                }}
              >
                <Shuffle size={17} />
              </button>
              <Favorite state={state} update={update} id={q.id} />
            </div>
            <div className="tc-face" aria-live="polite" key={q.id}>
              <div className="tc-term">
                <strong lang="en">{q.vocabulary}</strong>
                <button className="icon-btn" aria-label="朗读单词" onClick={speak}>
                  <Volume2 size={19} />
                </button>
              </div>
              {voiceError && <small className="muted">此设备暂时无法朗读英语</small>}
              {show && <p className="tc-meaning">{q.vocabularyZh}</p>}
              <p className="tc-example" lang="en">
                {example[0]}
                <mark>{show ? answer?.text : "____"}</mark>
                {example[1]}
              </p>
              {show && <p className="tc-note">{q.explanation.join(" ")}</p>}
              <button className="tc-link" aria-expanded={show} onClick={() => setRevealed(show ? "" : q.id)}>
                <RotateCw size={16} />
                {show ? "收起释义" : "查看释义"}
              </button>
            </div>
          </div>
          <div className="tc-word-controls">
            <button className="btn" disabled={current === 0} onClick={() => go(current - 1)}>
              <ChevronLeft size={16} />
              上一个
            </button>
            <button
              className="btn primary"
              aria-pressed={known.has(q.id)}
              onClick={() => {
                update({ ...state, knownWords: toggle(state.knownWords, q.id) });
                go(
                  filter === "全部" && !known.has(q.id) && current + 1 < rows.length ? current + 1 : current,
                );
              }}
            >
              <Check size={17} />
              {known.has(q.id) ? "取消掌握" : "已掌握"}
            </button>
            <button className="btn" disabled={current === rows.length - 1} onClick={() => go(current + 1)}>
              下一个
              <ChevronRight size={16} />
            </button>
          </div>
          <button className="btn tc-word-class" onClick={() => start(rows, "商务词汇 · 填空练习")}>
            <BookOpen size={17} />
            填空练习 · {rows.length} 题
          </button>
        </>
      ) : (
        <div className="panel tc-empty">
          <BookOpen />
          <strong>
            {query
              ? "没有找到匹配的单词"
              : filter === "未掌握"
                ? "已掌握全部词汇"
                : "还没有标记为已掌握的词汇"}
          </strong>
          <button
            className="btn"
            onClick={() => {
              setQuery("");
              setFilter("全部");
              go(0);
            }}
          >
            查看全部
          </button>
        </div>
      )}
    </section>
  );
}

export default function Collections(props: Props) {
  return props.initialTab === "words" ? (
    <Words {...props} />
  ) : (
    <Lists {...props} initialTab={props.initialTab} />
  );
}
