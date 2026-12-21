"use client";

import type { ReactNode } from "react";
import { Eraser, Pencil, Undo2 } from "lucide-react";
import PassagePen from "./passage-pen";
import { usePen } from "./pen-provider";
import "./pen.css";

export { PenProvider } from "./pen-provider";

export function PenSurface({ id, children }: { id: string; children: ReactNode }) {
  return (
    <PassagePen id={id} key={id}>
      {children}
    </PassagePen>
  );
}

export function PenButton() {
  const { drawing, toggle, area } = usePen();
  return (
    <span className="pen-tools" data-pen-control>
      <button
        type="button"
        className="icon-btn"
        aria-label="画笔"
        title="画笔"
        aria-pressed={drawing}
        onClick={toggle}
      >
        <Pencil size={18} />
      </button>
      {drawing && (
        <span className="pen-actions" role="group" aria-label="笔迹操作">
          <button
            type="button"
            className="icon-btn"
            title="撤销上一笔"
            aria-label="撤销上一笔"
            disabled={!area}
            onClick={area?.undo}
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="清除本区域笔迹"
            aria-label="清除本区域笔迹"
            disabled={!area}
            onClick={area?.clear}
          >
            <Eraser size={17} />
          </button>
        </span>
      )}
    </span>
  );
}
