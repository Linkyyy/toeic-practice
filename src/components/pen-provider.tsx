"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

interface DrawingArea {
  element: HTMLDivElement;
  hasInk: boolean;
  undo: () => void;
  clear: () => void;
}

const PenContext = createContext<{
  drawing: boolean;
  toggle: () => void;
  area?: DrawingArea;
  registerArea: (area: DrawingArea) => () => void;
  activateArea: (element: HTMLDivElement) => void;
} | null>(null);

export function usePen() {
  const pen = useContext(PenContext);
  if (!pen) throw new Error("Pen controls require PenProvider");
  return pen;
}

export function PenProvider({ children }: { children: ReactNode }) {
  const [drawing, setDrawing] = useState(false);
  const [areas, setAreas] = useState<DrawingArea[]>([]);
  const [lastArea, activateArea] = useState<HTMLDivElement | null>(null);

  const registerArea = useCallback((area: DrawingArea) => {
    setAreas((previous) => [...previous, area]);
    return () => setAreas((previous) => previous.filter((item) => item !== area));
  }, []);

  const area =
    areas.find((item) => item.element === lastArea && item.hasInk) ?? areas.find((item) => item.hasInk);
  return (
    <PenContext.Provider
      value={{ drawing, toggle: () => setDrawing(!drawing), area, registerArea, activateArea }}
    >
      {children}
    </PenContext.Provider>
  );
}
