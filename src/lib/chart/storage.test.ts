import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findSample, sampleDoc } from "./samples";
import { forgetCharts, handOver, isUntouchedSample, loadSaved, normalizeDoc, storeSaved, takeHandover, takeOldDraft } from "./storage";
import { LEGACY_LOOK, defaultSpec, type ChartDoc } from "./types";

let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) },
    addEventListener: () => {},
    removeEventListener: () => {},
  });
});
afterEach(() => vi.unstubAllGlobals());

const umbrellas = findSample("umbrellas");
if (!umbrellas) throw new Error("The sample is gone.");
const doc: ChartDoc = { ...sampleDoc(umbrellas), name: "Rain", seededName: false };
/** A chart the way the version of 2025 kept it. */
const old = { id: "old1", name: "Old chart", updatedAt: 5, data: { cells: [["A", "B"], ["x", 1], ["y", null]], hasHeader: true }, spec: { type: "bar", x: 0, series: [1], title: "Older", number: { prefix: "$" } } };

describe("a chart from an older version", () => {
  it("opens, and looks the way it did", () => {
    const read = normalizeDoc(old);
    expect(read).toMatchObject({ id: "old1", name: "Old chart", spec: { type: "bar", title: "Older", ...LEGACY_LOOK } });
    expect(read?.data.cells).toEqual([["A", "B"], ["x", "1"], ["y", ""]]);
    expect(read?.spec.number).toEqual({ ...defaultSpec().number, prefix: "$" });
    expect(read?.data.filters).toEqual([]);
  });

  it("moves over as the draft, once", () => {
    kept.set("chartsnap:current:v1", JSON.stringify(old));
    expect(takeOldDraft()?.name).toBe("Old chart");
    expect(takeOldDraft()).toBeNull();
  });

  it("is not worth keeping when it is an untouched sample", () => {
    kept.set("chartsnap:current:v1", JSON.stringify(sampleDoc(umbrellas)));
    expect(takeOldDraft()).toBeNull();
    expect(isUntouchedSample({ ...doc, spec: { ...doc.spec, type: "line" } })).toBe(false);
  });
});

it("anything that is no chart is left out", () => {
  for (const junk of [null, 5, "chart", [], {}, { data: {} }, { data: { cells: "no" } }]) expect(normalizeDoc(junk)).toBeNull();
  kept.set("chartsnap:charts:v1", JSON.stringify([old, null, { broken: true }]));
  expect(loadSaved().map((one) => one.id)).toEqual(["old1"]);
  kept.set("chartsnap:charts:v1", "{not json");
  expect(loadSaved()).toEqual([]);
});

it("saved charts come back as they were", () => {
  expect(storeSaved([doc])).toBe(true);
  expect(loadSaved()).toEqual([JSON.parse(JSON.stringify(doc))]);
  forgetCharts();
  expect(loadSaved()).toEqual([]);
  expect(kept.size).toBe(0);
});

describe("a chart on its way from the front page", () => {
  it("arrives once", () => {
    handOver(doc);
    expect(takeHandover()?.name).toBe("Rain");
    expect(takeHandover()).toBeNull();
  });

  it("does not turn up days later", () => {
    kept.set("chartsnap:handover", JSON.stringify({ at: Date.now() - 180_000, doc }));
    expect(takeHandover()).toBeNull();
  });
});
