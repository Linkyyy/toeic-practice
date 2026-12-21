"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowUpRight,
  BookOpen,
  ChartNoAxesColumn,
  ChevronRight,
  Layers3,
  Menu,
  Settings2,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { DISPLAY_STORAGE_KEY, themeOptions } from "@/lib/display-config";
import { createSession, expire, statsOf, withSessions } from "@/lib/study";
import type { Session, Settings as Preferences } from "@/lib/types";
import { save, useStudy } from "@/lib/storage";
import { Dialog, Switch } from "@/components/Dialog";
import Home, { DrillSetup, MockSetup, type Launch, type Setup } from "@/components/Home";
import Collections from "@/components/Collections";
import History from "@/components/History";
import Account from "@/components/Account";
import Exercise, { Results } from "@/components/Exercise";

const links = [
  ["home", "练习", BookOpen],
  ["history", "学习记录", ChartNoAxesColumn],
  ["words", "词汇卡", Layers3],
  ["favorites", "收藏", Star],
] as const;
function subscribe(fn: () => void) {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
}
const hash = () => location.hash.slice(1) || "home";
const go = (page: string) => {
  location.hash = page;
};
function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <a href="#home" className="brand" onClick={onClick}>
      <span className="logo" />
      TOEIC <b>Practice</b>
    </a>
  );
}

function Settings({
  prefs,
  update,
  help,
}: {
  prefs: Preferences;
  update: (prefs: Preferences) => void;
  help: () => void;
}) {
  const patch = (p: Partial<Preferences>) => update({ ...prefs, ...p });
  return (
    <div className="prefs">
      <div className="prefs-appearance">
        <h4>主题</h4>
        <div className="theme-grid" role="group" aria-label="主题">
          {themeOptions.map(([key, name]) => (
            <button
              className={prefs.theme === key ? "chosen" : ""}
              onClick={() => patch({ theme: key })}
              key={key}
            >
              <span data-palette={key} className="theme-preview">
                <i className="theme-preview-line" />
                <i className="theme-preview-action" />
              </span>
              {name}
            </button>
          ))}
        </div>
        <div className="font-row">
          题目字号
          <input
            type="range"
            min={14}
            max={26}
            value={prefs.fontSize}
            onChange={(e) => patch({ fontSize: Number(e.target.value) })}
            aria-label="题目字号"
          />
          {prefs.fontSize}px
        </div>
      </div>
      <div className="prefs-options">
        <Switch label="允许左右滑动切题" checked={prefs.swipe} onChange={(swipe) => patch({ swipe })} />
        <Switch label="自动播放听力" checked={prefs.autoplay} onChange={(autoplay) => patch({ autoplay })} />
        <Switch label="显示画笔" checked={prefs.pen} onChange={(pen) => patch({ pen })} />
        <Switch label="启用英文查词" checked={prefs.lookup} onChange={(lookup) => patch({ lookup })} />
        <small>查看解析时，电脑划词，手机轻点单词。</small>
        <Switch
          label="打乱可随机排序的选项"
          checked={prefs.shuffle}
          onChange={(shuffle) => patch({ shuffle })}
        />
        <small>仅限新练习，录音选项、位置题和整套阅读卷除外。</small>
      </div>
      <button className="help-link" onClick={help}>
        说明与帮助
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
function Help() {
  return (
    <div className="help-body">
      <h4>模拟考试</h4>
      <p>
        6 套阅读卷每套 100 题。整卷另配 100 道听力题，使用合成语音，卷间部分录音重复。限时整卷按听力 45
        分钟、阅读 75 分钟分段计时，离开页面计时仍继续。
      </p>
      <h4>答题与复习</h4>
      <p>
        按 1–4 选择，Enter
        提交或继续，方向键切题。练习提交后显示解析，听力可逐句重听。答错的题会进入错题本，按 1、3、7、14、30
        天间隔安排复习。
      </p>
      <h4>记录与数据</h4>
      <p>记录保存在当前浏览器，可在「账号与数据」导出和导入。云端备份需由站点部署者配置。</p>
      <h4>题库与估分</h4>
      <p>
        练习素材由开源模拟题整理，部分题目或解析可能有误。估分按答对比例线性换算。本站与 ETS
        无关联，成绩仅供练习参考。
      </p>
      <a href="/credits" target="_blank" rel="noreferrer">
        题库来源与许可 <ArrowUpRight size={15} />
      </a>
    </div>
  );
}

export default function Page() {
  const { data: state, warning } = useStudy();
  const path = useSyncExternalStore(subscribe, hash, () => "home");
  const [route, id, at] = path.split("/");
  const [modal, setModal] = useState<"settings" | "account" | "help" | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [menu, setMenu] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function scroll() {
      clearTimeout(timer);
      setScrolling(true);
      timer = setTimeout(() => setScrolling(false), 600);
    }
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", scroll);
      clearTimeout(timer);
    };
  }, []);
  const stats = useMemo(() => statsOf(state.sessions), [state.sessions]);
  const session = state.sessions.find((s) => s.id === id);
  const inSession = !!session && ["run", "review", "result"].includes(route);
  const tab = route === "due" || route === "wrong" ? "favorites" : route;
  const theme = state.settings.theme;

  useEffect(() => {
    const m = window.matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      document.documentElement.dataset.theme = theme === "system" ? (m.matches ? "dark" : "light") : theme;
    }
    apply();
    m.addEventListener("change", apply);
    return () => m.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem(DISPLAY_STORAGE_KEY, JSON.stringify({ theme }));
    } catch {}
  }, [theme]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  useEffect(() => {
    function refresh() {
      const now = Date.now();
      const next = state.sessions.map((s) => expire(s, now));
      if (next.some((s, i) => s !== state.sessions[i])) save(withSessions(state, next));
    }
    const deadlines = state.sessions.flatMap((s) => (s.deadline && !s.finished ? [s.deadline] : []));
    if (!deadlines.length) return;
    const timer = setTimeout(refresh, Math.max(0, Math.min(...deadlines) - Date.now() + 10));
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [state]);
  const [today, setToday] = useState(() => Date.now());
  useEffect(() => {
    function tick() {
      setToday(Date.now());
    }
    const timer = setInterval(tick, 60000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const due = Array.from(stats).filter(
    ([key, s]) => s.wrong && !state.mastered.includes(key) && s.due <= today,
  ).length;
  function openSession(s: Session, index?: number) {
    if (index !== undefined && !s.finished) replace({ ...s, index });
    go(
      (s.finished ? (index === undefined ? "result" : "review") : "run") +
        "/" +
        s.id +
        (index === undefined ? "" : "/" + index),
    );
  }
  function replace(next: Session) {
    save(
      withSessions(
        state,
        state.sessions.map((s) => (s.id === next.id ? next : s)),
      ),
    );
  }
  const launch: Launch = (rows, title, mode, minutes) => {
    const s = createSession(title, rows, mode, minutes, state.settings.shuffle);
    save({ ...state, sessions: [s, ...state.sessions] });
    setSetup(null);
    openSession(s);
  };
  function show(m: typeof modal) {
    setMenu(false);
    setModal(m);
  }
  const nav = links.map(([key, name, Icon]) => (
    <a
      key={key}
      href={"#" + key}
      aria-current={tab === key ? "page" : undefined}
      onClick={() => setMenu(false)}
    >
      <Icon size={18} />
      {name}
    </a>
  ));
  const settingsButton = (
    <button aria-label="设置" onClick={() => show("settings")}>
      <Settings2 size={18} />
      设置
    </button>
  );
  const accountButton = (
    <button className="account-btn" onClick={() => show("account")}>
      <UserRound size={17} />
      账号与数据
    </button>
  );
  return (
    <>
      {!inSession && (
        <header className="app-header">
          <div className="wrap nav-shell">
            <Brand />
            <nav>{nav}</nav>
            <div className="nav-actions">
              {settingsButton}
              {accountButton}
            </div>
          </div>
        </header>
      )}
      {warning && (
        <p role="alert" className="save-warning">
          {warning}
        </p>
      )}
      <main className={inSession ? "exercise-shell" : "wrap app-main"}>
        {inSession ? (
          session.finished && route !== "review" ? (
            <Results
              session={session}
              review={(n) => openSession(session, n)}
              retry={(rows, title) => launch(rows, title, "practice", 0)}
            />
          ) : (
            <Exercise
              key={path}
              session={session}
              update={replace}
              state={state}
              save={save}
              settings={() => show("settings")}
              initialIndex={Number(at)}
              showResult={() => openSession(session)}
            />
          )
        ) : route === "history" ? (
          <History
            state={state}
            openSession={openSession}
            removeSession={(key) => save({ ...state, sessions: state.sessions.filter((s) => s.id !== key) })}
            clearHistory={() => save({ ...state, sessions: [], mastered: [] })}
          />
        ) : route === "favorites" || route === "wrong" || route === "due" || route === "words" ? (
          <Collections
            key={route}
            initialTab={route}
            state={state}
            update={save}
            stats={stats}
            start={(pool, title) => launch(pool, title, "practice", 0)}
          />
        ) : (
          <Home
            stats={stats}
            resume={state.sessions.find((s) => !s.finished)}
            due={due}
            setup={setSetup}
            open={openSession}
          />
        )}
      </main>
      {!inSession && (
        <>
          <footer className="wrap app-footer">
            <span>TOEIC Practice</span>
            <button onClick={() => show("help")}>说明与帮助</button>
            <a href="/credits" rel="noreferrer" target="_blank">
              题库来源 <ArrowUpRight size={13} />
            </a>
          </footer>
          <div className="floating-nav">
            {menu && (
              <>
                <button className="menu-shade" aria-label="收起导航" onClick={() => setMenu(false)} />
                <nav className="panel">
                  <Brand onClick={() => setMenu(false)} />
                  {nav}
                  {settingsButton}
                  {accountButton}
                </nav>
              </>
            )}
            <button
              className={scrolling && !menu ? "fab minimized" : "fab"}
              aria-label="导航菜单"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </>
      )}
      {setup?.kind === "mock" && <MockSetup close={() => setSetup(null)} launch={launch} />}
      {setup?.kind === "drill" && (
        <DrillSetup close={() => setSetup(null)} launch={launch} config={setup} stats={stats} />
      )}
      {modal && (
        <Dialog
          title={modal === "account" ? "账号与数据" : modal === "settings" ? "答题设置" : "说明与帮助"}
          close={() => show(null)}
        >
          {modal === "settings" ? (
            <Settings
              prefs={state.settings}
              update={(settings) => save({ ...state, settings })}
              help={() => show("help")}
            />
          ) : modal === "account" ? (
            <Account
              state={state}
              restore={(data) => {
                save(data, true);
                show(null);
                go("home");
              }}
            />
          ) : (
            <Help />
          )}
        </Dialog>
      )}
    </>
  );
}
