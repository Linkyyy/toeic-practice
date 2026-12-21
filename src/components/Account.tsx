"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  LogOut,
  RefreshCw,
  Upload,
} from "lucide-react";
import {
  CloudRequestError,
  requestCloudBackup as api,
  type BackupInfo,
  type CloudState,
} from "@/lib/cloud-backup-client";
import { parseBackup } from "@/lib/study";
import type { StudyState } from "@/lib/types";
import "./account.css";

type Pending = { kind: "upload" } | { kind: "restore"; data: StudyState; source: string };

function download(state: StudyState) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `TOEIC-Practice-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function checked(data: unknown): StudyState {
  try {
    return parseBackup(data);
  } catch {
    throw new CloudRequestError(422, "备份与当前 TOEIC 题库不兼容，未修改本地记录。");
  }
}

export default function Account({
  state,
  restore,
}: {
  state: StudyState;
  restore: (data: StudyState) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [cloud, setCloud] = useState<CloudState | null>(null);
  const [offline, setOffline] = useState(false);
  const [register, setRegister] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    let active = true;
    api("/auth")
      .then((result) => {
        if (active) setCloud(result);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setPending(null);
      setMessage(error instanceof CloudRequestError ? error.message : "操作未完成，请检查后重试。");
      if (error instanceof CloudRequestError && [401, 409].includes(error.status)) {
        try {
          setCloud(await api("/auth"));
        } catch {
          setOffline(true);
          setCloud(null);
        }
      }
    } finally {
      setBusy("");
    }
  }

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (register && values.get("password") !== values.get("confirmPassword")) {
      setMessage("两次输入的密码不一致。");
      return;
    }
    void run(register ? "正在创建账号…" : "正在登录…", async () => {
      setCloud(
        await api("/auth", { action: register ? "register" : "login", ...Object.fromEntries(values) }),
      );
      setRegister(false);
      setVisible(false);
    });
  }

  function selectFile(selected: File) {
    void run("正在检查备份…", async () => {
      if (selected.size > 12 * 1024 * 1024)
        throw new CloudRequestError(413, "备份文件超过 12 MiB，请检查文件。");
      const text = await selected.text();
      let decoded: unknown;
      try {
        decoded = JSON.parse(text);
      } catch {
        throw new CloudRequestError(400, "无法读取 JSON，请选择导出的 TOEIC 备份。");
      }
      setPending({ kind: "restore", source: selected.name, data: checked(decoded) });
    });
  }

  function loadCloud() {
    if (!cloud?.user) return;
    const username = cloud.user.username;
    void run("正在读取云端记录…", async () => {
      const result = await api<{ data: unknown; backup: BackupInfo }>(
        `?account=${encodeURIComponent(username)}`,
      );
      setCloud({ ...cloud, backup: result.backup });
      setPending({ kind: "restore", data: checked(result.data), source: `${username} 的云备份` });
    });
  }

  function confirm() {
    if (pending?.kind === "restore") {
      restore(pending.data);
      setPending(null);
      setMessage("已导入学习记录、收藏和设置。");
    } else if (pending?.kind === "upload" && cloud?.user) {
      void run("正在备份…", async () => {
        const result = await api<{ backup: BackupInfo }>("", {
          data: state,
          expectedUsername: cloud.user?.username,
          expectedRevision: cloud.backup?.revision ?? null,
        });
        setCloud({ ...cloud, backup: result.backup });
        setPending(null);
        setMessage("已保存到云端。");
      });
    }
  }

  return (
    <div className="account-panel" aria-busy={!!busy}>
      {pending ? (
        <section>
          <h3>{pending.kind === "upload" ? "备份到云端" : "导入备份"}</h3>
          <p className="muted">
            {pending.kind === "upload"
              ? `将当前设备的学习记录、收藏和设置保存到 ${cloud?.user?.username}，替换该账号原有的云备份。`
              : `「${pending.source}」将替换本机的学习记录、收藏和设置，包括未完成的进度。导入前可以先导出本地记录。`}
          </p>
          {pending.kind === "restore" && (
            <button className="btn" onClick={() => download(state)}>
              <Download size={16} />
              导出本地记录
            </button>
          )}
          <div className="account-row">
            <button className="btn" disabled={!!busy} onClick={() => setPending(null)}>
              取消
            </button>
            <button className="btn primary" disabled={!!busy} onClick={confirm}>
              {pending.kind === "upload" ? "确认备份" : "确认替换"}
            </button>
          </div>
        </section>
      ) : (
        <>
          {!cloud ? (
            <div className="account-row">
              <span className="muted">{offline ? "云端暂时无法连接" : "正在检查账号…"}</span>
              {offline && (
                <button
                  className="btn"
                  disabled={!!busy}
                  onClick={() =>
                    run("正在连接…", async () => {
                      setCloud(await api("/auth"));
                      setOffline(false);
                    })
                  }
                >
                  <RefreshCw size={16} />
                  重试
                </button>
              )}
            </div>
          ) : !cloud.configured ? (
            <p className="account-note muted">
              学习进度自动保存在当前浏览器。本站暂未开启云备份，可用 JSON 文件在设备间迁移。
            </p>
          ) : cloud.user ? (
            <section>
              <div className="account-row">
                <h3>
                  <Cloud size={18} />
                  {cloud.user.username}
                </h3>
                <button
                  className="btn"
                  disabled={!!busy}
                  onClick={() =>
                    run("正在退出…", async () => {
                      await api("/auth", { action: "logout" });
                      setCloud({ configured: true, user: null, backup: null });
                      setMessage("已退出账号，当前设备的记录仍保留。");
                    })
                  }
                >
                  <LogOut size={16} />
                  退出
                </button>
              </div>
              <p className="muted">
                {cloud.backup
                  ? `上次备份 · ${new Date(cloud.backup.savedAt).toLocaleString("zh-CN")} · ${Math.ceil(cloud.backup.bytes / 1024)} KB`
                  : "还没有云备份。保存后可在其他设备登录并导入。"}
              </p>
              <div className="account-row">
                <button
                  className="btn primary"
                  disabled={!!busy}
                  onClick={() => {
                    setMessage("");
                    setPending({ kind: "upload" });
                  }}
                >
                  <CloudUpload size={17} />
                  云端备份
                </button>
                <button className="btn" disabled={!!busy || !cloud.backup} onClick={loadCloud}>
                  <CloudDownload size={17} />
                  云端导入
                </button>
              </div>
            </section>
          ) : (
            <section>
              <div className="account-row account-tabs">
                {["登录", "注册"].map((label, index) => (
                  <button
                    key={label}
                    disabled={!!busy}
                    aria-pressed={register === !!index}
                    onClick={() => {
                      setRegister(!!index);
                      setVisible(false);
                      setMessage("");
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form key={String(register)} onSubmit={authenticate}>
                <fieldset disabled={!!busy}>
                  <label>
                    用户名
                    <input
                      name="username"
                      autoComplete="username"
                      required
                      pattern="[A-Za-z0-9_]{3,32}"
                      placeholder="3–32 位字母、数字或下划线"
                    />
                  </label>
                  <div className="account-password">
                    <label>
                      密码
                      <input
                        name="password"
                        type={visible ? "text" : "password"}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete={register ? "new-password" : "current-password"}
                        placeholder="8–128 位"
                      />
                    </label>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={visible ? "隐藏密码" : "显示密码"}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {register && (
                    <label>
                      确认密码
                      <input
                        type={visible ? "text" : "password"}
                        required
                        name="confirmPassword"
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                      />
                    </label>
                  )}
                  <button className="btn primary" type="submit">
                    {register ? "创建账号" : "登录"}
                  </button>
                </fieldset>
              </form>
            </section>
          )}
          <section>
            <h3>
              <HardDrive size={18} />
              本地备份
            </h3>
            <div className="account-row">
              <button className="btn" disabled={!!busy} onClick={() => download(state)}>
                <Download size={16} />
                导出 JSON
              </button>
              <button className="btn" disabled={!!busy} onClick={() => file.current?.click()}>
                <Upload size={16} />
                导入 JSON
              </button>
              <input
                type="file"
                accept="application/json,.json"
                hidden
                ref={file}
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  event.target.value = "";
                  if (selected) selectFile(selected);
                }}
              />
            </div>
          </section>
        </>
      )}
      {(busy || message) && (
        <p className="account-note" role="status">
          {busy || message}
        </p>
      )}
    </div>
  );
}
