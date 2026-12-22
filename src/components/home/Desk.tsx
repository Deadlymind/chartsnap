"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { AUTO_STORY, writeCells } from "@/lib/chart/document";
import { SAMPLES, sampleDoc } from "@/lib/chart/samples";
import { switchType } from "@/lib/chart/switch";
import { presentData } from "@/lib/chart/presentation";
import type { ChartDoc, ChartType } from "@/lib/chart/types";

/** The kinds the front page switches between. */
export const KINDS = ["column", "bar", "line", "area", "scatter", "donut"] as const satisfies readonly ChartType[];

const START = sampleDoc(SAMPLES[0]);
const VALUE = 1;

interface DeskState {
  /** The chart the visitor is working on. It is the same in every section and goes to the editor as it is. */
  doc: ChartDoc;
  changed: boolean;
  /** The data row of the table, counted without its header. */
  setValue: (row: number, text: string) => void;
  setType: (type: ChartType) => void;
  /** Follow this finding, or "auto" for the strongest. */
  tell: (id: string) => void;
  reset: () => void;
}

const Desk = createContext<DeskState | null>(null);

export function DeskProvider({ children }: { children: ReactNode }) {
  const [doc, setDoc] = useState(START);
  const setValue = useCallback((row: number, text: string) => setDoc((d) => (d.data.cells[row + 1][VALUE] === text ? d : { ...d, data: writeCells(d.data, row + 1, VALUE, [[text]]) })), []);
  const setType = useCallback((type: ChartType) => setDoc((d) => ({ ...d, spec: { ...d.spec, ...switchType(d.spec, presentData(d.data, "en").ds, type) } })), []);
  const tell = useCallback((id: string) => setDoc((d) => ({ ...d, spec: { ...d.spec, story: { ...AUTO_STORY, id } } })), []);
  const reset = useCallback(() => setDoc((d) => ({ ...d, data: START.data, spec: { ...d.spec, story: AUTO_STORY } })), []);
  const state = useMemo(() => ({ doc, changed: doc.data !== START.data, setValue, setType, tell, reset }), [doc, setValue, setType, tell, reset]);
  return <Desk.Provider value={state}>{children}</Desk.Provider>;
}

export function useDesk(): DeskState {
  const state = useContext(Desk);
  if (!state) throw new Error("useDesk needs a DeskProvider above it");
  return state;
}
