/** The way from a document to its picture: read the table, find the story, tell it, draw it. */
import { findStories, tellStory, type Finding } from "./findings";
import { presentData, presentSpec } from "./presentation";
import { buildScene, type Scene } from "./render";
import type { Measure } from "./svg";
import type { ChartDoc, ChartSpec, Dataset } from "./types";

export interface Reading {
  ds: Dataset;
  /** Everything worth saying about the plotted numbers, the strongest first. */
  found: Finding[];
  /** The settings with the story told and sample texts in the language of the page. */
  spec: ChartSpec;
}

export function readDoc(doc: ChartDoc, lang: string): Reading {
  const { ds } = presentData(doc.data, lang);
  return readSpec(ds, doc.spec, lang);
}

export function readSpec(ds: Dataset, spec: ChartSpec, lang: string): Reading {
  const found = findStories(ds, spec);
  return { ds, found, spec: presentSpec(tellStory(spec, found), ds, lang) };
}

/** Draws a reading. `patch` changes only this picture, such as its size. */
export const draw = (reading: Reading, measure: Measure, patch?: Partial<ChartSpec>): Scene => buildScene(reading.ds, patch ? { ...reading.spec, ...patch } : reading.spec, measure);

/** The text scale that prints axis labels about `px` tall on a chart of this size. */
export function textScaleFor(width: number, height: number, px: number): number {
  const base = Math.min(34, Math.max(9, Math.min(width, height * 1.7) / 62));
  return Math.min(1.8, Math.max(0.6, px / (base * 0.92)));
}
