"use client";
import { createContext, useContext } from "react";
import type { Finding } from "@/lib/chart/findings";
import type { Scene } from "@/lib/chart/render";
import type { ChartDoc, ChartSpec, DataState, Dataset, Focus } from "@/lib/chart/types";

/** What every part of the workspace shares. */
export interface Work {
  doc: ChartDoc;
  /** The table as it is shown: the texts of a sample in the language of the page. */
  data: DataState;
  ds: Dataset;
  /** The settings as they are kept. */
  spec: ChartSpec;
  /** The settings with the story told, as they are drawn. */
  told: ChartSpec;
  /** What the numbers say, the strongest first. */
  found: Finding[];
  /** The finding that the headline, the colours or the evidence come from. */
  story: Finding | null;
  /** Set when the headline was written for other numbers, with what they say now. */
  doubt: { now: Finding | null } | null;
  /** What stands in the accent colour, whether the headline or the visitor chose it. */
  lit: Focus | null;
  scene: Scene;
  /** Changes with the same label in quick succession are undone in one step. */
  edit: (change: (doc: ChartDoc) => ChartDoc, label?: string) => void;
  set: (patch: Partial<ChartSpec>, label?: string) => void;
  /** Keeps a headline in somebody's own words, and what the numbers said when it was written. */
  write: (title: string, label?: string) => void;
  /** Lets a finding write the headline, colour the chart and draw its evidence. */
  tell: (finding: Finding) => void;
}

export const WorkContext = createContext<Work | null>(null);

export function useWork(): Work {
  const work = useContext(WorkContext);
  if (!work) throw new Error("useWork needs the editor above it");
  return work;
}
