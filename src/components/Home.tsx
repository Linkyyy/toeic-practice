import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  ClipboardList,
  Clock3,
  Headphones,
  Layers3,
  ListChecks,
  Play,
  RotateCcw,
  Shuffle,
  Target,
} from "lucide-react";
import { bank, drill, listening, papers, partNames, parts, reading, vocabulary } from "@/lib/bank";
import type { Mode, Part, Question, Session } from "@/lib/types";
import { score, type Stats } from "@/lib/study";
import { Dialog, Switch } from "./Dialog";

export type Launch = (rows: Question[], title: string, mode: Mode, minutes: number) => void;
export type Setup = { kind: "mock" } | { kind: "drill"; part?: Part; pool?: Question[]; title?: string };
type Props = {
  stats: Stats;
  resume?: Session;
  due: number;
  setup: (config: Setup) => void;
  open: (s: Session) => void;
};

const count = (p: Part) => bank.filter((q) => q.part === p && q.source !== "quest");
export default function Home({ stats, resume, due, setup, open }: Props) {
  return (
    <>
      <section className="home-hero">
        <div className="hero-copy">
          <div className="kicker">LISTENING &amp; READING</div>
          <h1>TOEIC 模拟考试</h1>
          <div className="hero-facts">
            <span>
              <ClipboardList />
              200 道题
            </span>
            <span>
              <Clock3 />
              120 分钟
            </span>
            <span>
              <Target />
              满分 990
            </span>
          </div>
          <button className="btn primary hero-cta" onClick={() => setup({ kind: "mock" })}>
            开始模考
            <ArrowRight size={19} />
          </button>
        </div>
        <div className="hero-art" aria-hidden />
      </section>
      {(resume || due > 0) && (
        <section className="home-resume panel">
          {resume && (
            <button onClick={() => open(resume)}>
              <Play size={17} />
              <strong>继续上次</strong>
              <span>
                {resume.title} · {score(resume).count}/{resume.ids.length}
              </span>
              <ChevronRight size={16} />
            </button>
          )}
          {due > 0 && (
            <a href="#due">
              <RotateCcw size={16} />
              到期复习 · {due} 题<ChevronRight size={16} />
            </a>
          )}
        </section>
      )}
      <div className="section-title">
        <h2>专项练习</h2>
        <button className="btn custom-btn" onClick={() => setup({ kind: "drill" })}>
          <Shuffle size={16} />
          自选练习
        </button>
      </div>
      <section className="categories">
        {[true, false].map((audio) => (
          <article className={"panel category" + (audio ? "" : " reading")} key={String(audio)}>
            <div className="category-head">
              <span className="category-symbol">{audio ? <Headphones /> : <BookOpen />}</span>
              <h3>
                {audio ? "听力" : "阅读"} <span>{audio ? "Listening" : "Reading"}</span>
              </h3>
              <span className="category-count">
                共 {bank.filter((q) => audio === q.part <= 4).length.toLocaleString("en-US")} 题
              </span>
            </div>
            {parts
              .filter((p) => audio === p <= 4)
              .map((p) => {
                const rows = count(p),
                  done = rows.filter((q) => stats.has(q.id)).length;
                return (
                  <button className="practice-row" key={p} onClick={() => setup({ kind: "drill", part: p })}>
                    <span className="part-pill">Part {p}</span>
                    <strong>{partNames[p]}</strong>
                    <span className="row-total">
                      {done > 0 && <b>{done} / </b>}
                      {rows.length} 题
                    </span>
                    <ChevronRight size={17} />
                  </button>
                );
              })}
            {!audio && (
              <button
                className="practice-row"
                onClick={() => setup({ kind: "drill", pool: vocabulary, title: "商务词汇" })}
              >
                <span className="part-pill">
                  <Layers3 size={17} />
                </span>
                <strong>商务词汇</strong>
                <span className="row-total">{vocabulary.length} 题</span>
                <ChevronRight size={17} />
              </button>
            )}
          </article>
        ))}
      </section>
    </>
  );
}
export function MockSetup({ launch, close }: { launch: Launch; close: () => void }) {
  const [paper, setPaper] = useState(1);
  const [scope, setScope] = useState(0);
  const [timed, setTimed] = useState(true);
  const [mode, setMode] = useState<Mode>("exam");
  const title = ["整卷", "阅读", "听力"][scope];
  const minutes = [120, 75, 45][scope];
  function start() {
    const rows = [...(scope === 1 ? [] : listening(paper)), ...(scope === 2 ? [] : reading(paper))];
    launch(rows, title + "模拟卷 " + String(paper).padStart(2, "0"), mode, timed ? minutes : 0);
  }
  return (
    <Dialog title="选择模拟考试" close={close}>
      <div className="form-stack">
        <div className="segmented">
          {["整卷", "仅阅读", "仅听力"].map((label, i) => (
            <button key={i} className={scope === i ? "active" : ""} onClick={() => setScope(i)}>
              {label}
            </button>
          ))}
        </div>
        <div>
          <h4>模拟试卷</h4>
          <div className="paper-grid">
            {papers.map((n) => (
              <button key={n} className={paper === n ? "chosen" : ""} onClick={() => setPaper(n)}>
                模拟卷 0{n}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h4>作答模式</h4>
          <div className="segmented">
            {(["exam", "practice"] as const).map((m) => (
              <button key={m} className={m === mode ? "active" : ""} onClick={() => setMode(m)}>
                {m === "exam" ? "考试模式" : "练习模式"}
              </button>
            ))}
          </div>
        </div>
        {mode === "exam" && (
          <Switch label={"限时 " + minutes + " 分钟"} checked={timed} onChange={setTimed} />
        )}
        <div className="form-hint">
          {mode === "exam"
            ? scope === 0
              ? "听力和阅读分段交卷。提交听力后进入阅读，整卷结束后查看解析。"
              : "交卷后统一显示成绩与解析。"
            : "每道题提交后可查看解析，随时退出保存进度。"}
          {scope !== 1 && "听力采用合成语音，卷间部分录音重复。"}
        </div>
        <button className="btn primary launch" onClick={start}>
          开始{mode === "exam" ? "考试" : "练习"} · {scope === 0 ? 200 : 100} 题<ArrowRight size={18} />
        </button>
      </div>
    </Dialog>
  );
}

export function DrillSetup({
  config,
  launch,
  close,
  stats,
}: {
  config: Extract<Setup, { kind: "drill" }>;
  launch: Launch;
  close: () => void;
  stats: Stats;
}) {
  const [selection, setSelection] = useState<Part[]>(config.part ? [config.part] : parts);
  const [amount, setAmount] = useState(config.pool ? Math.min(20, config.pool.length) : 10);
  const [random, setRandom] = useState(!config.pool);
  const [fresh, setFresh] = useState(false);
  const [exam, setExam] = useState(false);
  const [timed, setTimed] = useState(true);
  const [seed] = useState(() => Math.floor(Math.random() * 2 ** 32));
  const title =
    config.title || (config.part ? "Part " + config.part + " · " + partNames[config.part] : "自选练习");
  const rows = (config.pool ?? bank.filter((q) => selection.includes(q.part) && q.source !== "quest")).filter(
    (q) => !fresh || !stats.has(q.id),
  );
  const chosen = drill(rows, amount, seed, random);
  const minutes = Math.max(
    1,
    Math.ceil(chosen.reduce((sum, q) => sum + [20, 20, 35, 35, 24, 38, 59][q.part - 1], 0) / 60),
  );
  return (
    <Dialog title={title} close={close}>
      <div className="form-stack">
        {!config.pool && !config.part && (
          <div>
            <h4>选择题型</h4>
            <div className="part-select">
              {parts.map((p) => (
                <button
                  className={selection.includes(p) ? "chosen" : ""}
                  key={p}
                  onClick={() =>
                    setSelection(selection.includes(p) ? selection.filter((n) => n !== p) : [...selection, p])
                  }
                >
                  P{p} {partNames[p]}
                </button>
              ))}
              <button onClick={() => setSelection(selection.length === 7 ? [] : parts)}>
                {selection.length === 7 ? "清空" : "全选"}
              </button>
            </div>
          </div>
        )}
        <div>
          <h4>题目顺序</h4>
          <div className="segmented">
            <button className={random ? "active" : ""} onClick={() => setRandom(true)}>
              <Shuffle size={16} />
              随机抽题
            </button>
            <button className={!random ? "active" : ""} onClick={() => setRandom(false)}>
              <ListChecks size={16} />
              顺序练习
            </button>
          </div>
        </div>
        <div>
          <h4>
            练习数量 <small className="muted">共 {rows.length} 题可选</small>
          </h4>
          <div className="paper-grid quantity">
            {[5, 10, 20, 30].map((n) => (
              <button key={n} className={amount === n ? "chosen" : ""} onClick={() => setAmount(n)}>
                {n}
              </button>
            ))}
            <button className={amount === Infinity ? "chosen" : ""} onClick={() => setAmount(Infinity)}>
              全部
            </button>
          </div>
        </div>
        <div>
          {!config.pool && <Switch label="只练未做过的题" checked={fresh} onChange={setFresh} />}
          <Switch label="考试模式 · 交卷后看解析" checked={exam} onChange={setExam} />
          {exam && <Switch label={"限时 " + minutes + " 分钟"} checked={timed} onChange={setTimed} />}
        </div>
        {chosen.length > amount && (
          <div className="form-hint">保留共用材料下的完整题组，本次共 {chosen.length} 题。</div>
        )}
        <button
          className="btn primary launch"
          disabled={!chosen.length}
          onClick={() => launch(chosen, title, exam ? "exam" : "practice", exam && timed ? minutes : 0)}
        >
          {chosen.length ? "开始" + (exam ? "考试" : "练习") + " · " + chosen.length + " 题" : "暂无可用题目"}
          <ArrowRight size={18} />
        </button>
      </div>
    </Dialog>
  );
}
