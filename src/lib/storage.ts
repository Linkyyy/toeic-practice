import { useSyncExternalStore } from "react";
import { empty, parseBackup, storageKey } from "./study.ts";
import type { StudyState } from "./types";

type Snapshot = { data: StudyState; warning?: string };
const initial: Snapshot = { data: empty };
let current: Snapshot | undefined;
const listeners = new Set<() => void>();
function read() {
  if (!current) {
    try {
      const s = localStorage.getItem(storageKey);
      current = s ? { data: parseBackup(JSON.parse(s)) } : initial;
    } catch {
      current = {
        data: empty,
        warning: "本机记录读取失败。为保护已有记录，本次操作只保留在内存中，请导出备份。",
      };
    }
  }
  return current;
}
function notify() {
  listeners.forEach((fn) => fn());
}
export function save(data: StudyState, restore = false) {
  if (current?.warning && !restore) {
    current = { ...current, data };
    notify();
    return;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
    current = { data };
  } catch {
    current = { data, warning: "浏览器无法保存记录，请在关闭页面前导出本地备份。" };
  }
  notify();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  function refresh(event: StorageEvent) {
    if (event.key === storageKey) {
      current = undefined;
      notify();
    }
  }
  window.addEventListener("storage", refresh);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", refresh);
  };
}
export function useStudy() {
  return useSyncExternalStore(subscribe, read, () => initial);
}
