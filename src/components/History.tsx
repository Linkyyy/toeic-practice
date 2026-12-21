"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChartColumn,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Files,
  Flame,
  History as Clock,
  Search,
  Target,
  Trash2,
} from "lucide-react";
import { byId, partNames } from "@/lib/bank";
import { answerStatus, calendarDay, dayDate, percentage, studyReport, type Period } from "@/lib/report";
import type { Part, Session, StudyState } from "@/lib/types";
import { Dialog } from "./Dialog";
import "./history.css";

type Props = {
  state: StudyState;
  openSession: (session: Session, index?: number) => void;
  removeSession: (id: string) => void;
  clearHistory: () => void;
};
type Report = ReturnType<typeof studyReport>;
const dayNames = ["一", "二", "三", "四", "五", "六", "日"];
const pageSize = 8;
const statuses = { correct: "答对", wrong: "答错", selected: "已选", empty: "未作答" };
const filters = { all: "全部记录", ongoing: "进行中", finished: "已完成", practice: "练习", exam: "考试" };
const desktop = "(min-width: 820px)";
const isDesktop = () => matchMedia(desktop).matches;
const todayKey = () => calendarDay(Date.now());
const dateText = (key: number) => dayDate(key).toISOString().slice(0, 10).replaceAll("-", "/");
const percentText = (tally: Report["range"]) => (tally.answered ? percentage(tally) + "%" : "—");

function subscribeLayout(update: () => void) {
  const media = matchMedia(desktop);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

function subscribeClock(update: () => void) {
  const timer = window.setInterval(update, 60_000);
  window.addEventListener("focus", update);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", update);
  };
}

function Overview({ report }: { report: Report }) {
  const metrics = [
    { label: "已练题目", value: report.unique, unit: "题", Icon: Files },
    {
      label: "作答正确率",
      value: percentage(report.all) ?? "—",
      unit: report.all.answered ? "%" : "",
      Icon: Target,
    },
    { label: "完成练习 / 考试", value: report.all.completed, unit: "次", Icon: CircleCheck },
    { label: "连续学习", value: report.streak, unit: "天", Icon: Flame },
  ];
  return (
    <div className="hist-stats" aria-label="累计学习概况">
      {metrics.map(({ label, Icon, value, unit }) => (
        <div className="panel hist-stat" key={label}>
          <span>
            <Icon size={21} aria-hidden="true" />
          </span>
          <div>
            <small>{label}</small>
            <div>
              <strong>{value}</strong>
              {unit}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DailyChart({ report, weekly }: { report: Report; weekly: boolean }) {
  const [picked, pick] = useState<number | null>(null);
  const chosen = report.days.find((item) => item.day === picked);
  const peak = Math.max(1, ...report.days.map((item) => item.answered));
  const first = (dayDate(report.start).getUTCDay() + 6) % 7;
  const detail = (item: Report["days"][number]) =>
    dateText(item.day).slice(5) +
    " · 答对 " +
    item.correct +
    " 题，答错 " +
    (item.answered - item.correct) +
    " 题";
  return (
    <div className="hist-daily">
      <div className="hist-row">
        <h3>每日作答</h3>
        <span className="hist-key">
          <i />
          答对
          <i />
          答错
        </span>
      </div>
      <div className={weekly ? "hist-days" : "hist-days hist-days-month"}>
        {!weekly && dayNames.map((label) => <span key={label}>周{label}</span>)}
        {report.days.map((item, i) => {
          const disabled = item.day > report.end;
          return (
            <button
              key={item.day}
              disabled={disabled}
              style={!weekly && i === 0 ? { gridColumnStart: first + 1 } : undefined}
              aria-label={disabled ? dateText(item.day) : detail(item)}
              aria-pressed={picked === item.day}
              onClick={() => pick(item.day === picked ? null : item.day)}
            >
              {weekly && <b>{disabled ? "–" : item.answered}</b>}
              <span className="hist-stack" aria-hidden="true">
                <i style={{ height: (item.correct / peak) * 100 + "%" }} />
                <i style={{ height: ((item.answered - item.correct) / peak) * 100 + "%" }} />
              </span>
              <span>{weekly ? "周" + dayNames[i] : i + 1}</span>
            </button>
          );
        })}
      </div>
      <div className="hist-caption" aria-live="polite">
        {chosen
          ? detail(chosen)
          : report.range.answered
            ? "已提交 " + report.range.answered + " 题 · 正确率 " + percentText(report.range)
            : "本期暂无已提交的作答"}
      </div>
    </div>
  );
}

function Trends({ sessions }: { sessions: Session[] }) {
  const today = useSyncExternalStore(subscribeClock, todayKey, () => 0);
  const [period, setPeriod] = useState<Period>("week");
  const [offset, setOffset] = useState(0);
  const weekly = period === "week";
  const report = useMemo(
    () => studyReport(sessions, byId, today, period, offset),
    [sessions, today, period, offset],
  );
  const range = dateText(report.start) + " – " + dateText(report.end);
  return (
    <>
      <Overview report={report} />
      <section className="panel hist-report" aria-label="学习报告">
        <div className="hist-report-top hist-row">
          <div className="hist-tabs" role="group" aria-label="报告类型">
            {(["week", "month"] as const).map((value) => (
              <button
                key={value}
                aria-pressed={value === period}
                onClick={() => {
                  setPeriod(value);
                  setOffset(0);
                }}
              >
                {value === "week" ? "周报" : "月报"}
              </button>
            ))}
          </div>
          <div className="hist-navigate">
            <button
              className="icon-btn"
              aria-label={weekly ? "上周" : "上月"}
              onClick={() => setOffset(offset - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="hist-range"
              disabled={!offset}
              aria-label={range + (offset ? (weekly ? "，回到本周" : "，回到本月") : "")}
              onClick={() => setOffset(0)}
            >
              <CalendarDays size={15} />
              {range}
            </button>
            <button
              className="icon-btn"
              aria-label={weekly ? "下周" : "下月"}
              disabled={!offset}
              onClick={() => setOffset(offset + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className="hist-charts">
          <DailyChart key={period + offset} report={report} weekly={weekly} />
          <div className="hist-topics">
            <h3>题型正确率</h3>
            {report.parts.map((item) => (
              <div
                key={item.part}
                className="hist-part"
                title={partNames[item.part] + " · " + item.correct + "/" + item.answered}
              >
                <span>
                  Part {item.part}
                  <span>{partNames[item.part]}</span>
                </span>
                <span className="hist-track" aria-hidden="true">
                  <i style={{ width: (percentage(item) ?? 0) + "%" }} />
                </span>
                <b>{percentText(item)}</b>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function AnswerGrid({ session, openSession }: { session: Session; openSession: Props["openSession"] }) {
  const groups: { part: Part; indices: number[] }[] = [];
  session.ids.forEach((id, index) => {
    const { part } = byId[id];
    if (groups.at(-1)?.part !== part) groups.push({ part, indices: [] });
    groups.at(-1)!.indices.push(index);
  });
  return (
    <div className="hist-sheets">
      {groups.map(({ part, indices }) => (
        <div key={indices[0]}>
          <h4>
            Part {part} · {partNames[part]}
          </h4>
          <div className="hist-answers">
            {indices.map((index) => {
              const id = session.ids[index];
              const status = answerStatus(session, byId[id]);
              const locked =
                !session.finished && !!session.split && index >= session.split !== !!session.readingStarted;
              return (
                <button
                  key={id}
                  data-status={status}
                  disabled={locked}
                  aria-label={"第 " + (index + 1) + " 题，" + statuses[status]}
                  onClick={() => openSession(session, index)}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function RecordCard({
  session,
  openSession,
  onRemove,
}: {
  session: Session;
  openSession: Props["openSession"];
  onRemove: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const done = !!session.finished;
  const exam = session.mode === "exam";
  const count = session.ids.filter(
    (id) => session.answers[id] && (done || exam || session.checked[id]),
  ).length;
  const correct = done ? session.ids.filter((id) => answerStatus(session, byId[id]) === "correct").length : 0;
  const time = new Date(session.finished ?? session.started);
  const when = time.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return (
    <article className="panel hist-card">
      <div className="hist-row">
        <div className="hist-record-text">
          <h3>{session.title}</h3>
          <p>
            {when} · {exam ? "考试" : "练习"} ·{" "}
            {done ? "答对 " + correct : (exam ? "已选 " : "已提交 ") + count}/{session.ids.length} 题
          </p>
        </div>
        <button className="hist-resume" onClick={() => openSession(session)}>
          {done ? "查看结果" : "继续"}
          <ArrowRight size={16} />
        </button>
      </div>
      <div className="hist-track" aria-hidden="true">
        <i style={{ width: ((done ? correct : count) / session.ids.length) * 100 + "%" }} />
      </div>
      <div className="hist-row hist-details">
        <button onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
          <ChevronDown size={16} />
          答题卡
        </button>
        <button
          className="icon-btn"
          aria-label={"删除记录 " + session.title}
          title="删除记录"
          onClick={onRemove}
        >
          <Trash2 size={16} />
        </button>
      </div>
      {expanded && <AnswerGrid session={session} openSession={openSession} />}
    </article>
  );
}

export default function History({ state, openSession, removeSession, clearHistory }: Props) {
  const [filter, setFilter] = useState<keyof typeof filters>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Session | "all" | null>(null);
  const listRef = useRef<HTMLElement>(null);
  const wide = useSyncExternalStore(subscribeLayout, isDesktop, () => false);
  const records = state.sessions.filter(
    (s) =>
      (filter === "all" ||
        s.mode === filter ||
        (filter === "finished" && s.finished) ||
        (filter === "ongoing" && !s.finished)) &&
      s.title.toLowerCase().includes(search.toLowerCase().trim()),
  );
  const pages = Math.max(1, Math.ceil(records.length / pageSize));
  const here = Math.min(page, pages);
  const showing = records.slice((here - 1) * pageSize, here * pageSize);
  const columns = wide ? [showing.filter((_, i) => !(i % 2)), showing.filter((_, i) => i % 2)] : [showing];
  function goToPage(value: number) {
    setPage(value);
    listRef.current?.scrollIntoView({ block: "start" });
  }
  return (
    <div className="hist-page">
      <h1>
        <ChartColumn size={24} />
        学习记录
      </h1>
      <Trends sessions={state.sessions} />
      <section ref={listRef} className="hist-list">
        <div className="hist-row">
          <h2>
            <Clock size={20} />
            作答足迹
          </h2>
          {!!state.sessions.length && (
            <button className="hist-delete" onClick={() => setPending("all")}>
              <Trash2 size={15} />
              清空记录
            </button>
          )}
        </div>
        {!!state.sessions.length && (
          <div className="hist-filter">
            <label>
              <Search size={17} />
              <input
                type="search"
                aria-label="搜索练习名称"
                placeholder="搜索练习名称"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <select
              aria-label="筛选记录"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value as keyof typeof filters);
                setPage(1);
              }}
            >
              {Object.entries(filters).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
        {records.length ? (
          <div className="hist-columns">
            {columns.map((column, i) => (
              <div className="hist-column" key={i}>
                {column.map((session) => (
                  <RecordCard
                    key={session.id}
                    session={session}
                    openSession={openSession}
                    onRemove={() => setPending(session)}
                  />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <div className="panel hist-empty">
            {state.sessions.length ? "没有符合条件的记录" : "开始练习后，可在这里继续作答或回看解析。"}
          </div>
        )}
        {pages > 1 && (
          <div className="hist-pages">
            <button
              className="icon-btn"
              disabled={here === 1}
              aria-label="上一页"
              onClick={() => goToPage(here - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <select
              aria-label="跳到第几页"
              value={here}
              onChange={(event) => goToPage(Number(event.target.value))}
            >
              {Array.from({ length: pages }, (_, i) => (
                <option key={i} value={i + 1}>
                  第 {i + 1} / {pages} 页
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              disabled={here === pages}
              aria-label="下一页"
              onClick={() => goToPage(here + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </section>
      {pending && (
        <Dialog
          title={pending === "all" ? "清空全部学习记录？" : "删除这条记录？"}
          close={() => setPending(null)}
        >
          <div className="hist-confirm">
            <p>
              {pending === "all"
                ? "所有练习和考试的进度与统计数据都会被删除。"
                : "将删除「" + pending.title + "」的作答进度和统计数据。"}
              此操作无法撤销。
            </p>
            <div>
              <button className="btn" onClick={() => setPending(null)}>
                取消
              </button>
              <button
                className="btn"
                onClick={() => {
                  if (pending === "all") {
                    clearHistory();
                    setPage(1);
                    setFilter("all");
                    setSearch("");
                  } else removeSession(pending.id);
                  setPending(null);
                }}
              >
                {pending === "all" ? "确认清空" : "确认删除"}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
