import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findSample, sampleDoc } from "./samples";
import { classicDraft, classicSaves, forgetCharts, handOver, isUntouchedSample, loadSaved, normalizeDoc, onlyClassic, putBack, putBackClassic, shelve, storeSaved, takeHandover } from "./storage";
import { LEGACY_LOOK, defaultSpec, type ChartDoc } from "./types";

const [OWN, CLASSIC, CLASSIC_OPEN] = ["chartsnap:charts:v2", "chartsnap:charts:v1", "chartsnap:current:v1"];

let kept: Map<string, string>;
/** How many letters fit under one name. */
let room: number;
beforeEach(() => {
  kept = new Map();
  room = Infinity;
  const localStorage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > room) throw new Error("The storage is full.");
      kept.set(key, value);
    },
    removeItem: (key: string) => void kept.delete(key),
  };
  vi.stubGlobal("window", { localStorage, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal("localStorage", localStorage);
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

  it("keeps its lines on the axis of its columns only where that was chosen", () => {
    const axis = (secondAxis?: boolean) => normalizeDoc({ ...old, spec: { ...old.spec, secondAxis } })?.spec.lineAxis;
    expect([axis(), axis(true), axis(false)]).toEqual([defaultSpec().lineAxis, defaultSpec().lineAxis, "shared"]);
  });
});

describe("a chart of the classic design", () => {
  const version = (id: string, updatedAt: number, title = "Older") => ({ ...old, id, updatedAt, spec: { ...old.spec, title } });
  const there = (...charts: unknown[]) => void kept.set(CLASSIC, JSON.stringify(charts));
  const here = () => loadSaved().map((one) => `${one.id} ${one.spec.title}`);

  it("is here too, once, and stays as it is over there", () => {
    there(version("b", 6), version("a", 5));
    const text = kept.get(CLASSIC);
    expect(here()).toEqual(["b Older", "a Older"]);
    expect(here()).toEqual(["b Older", "a Older"]);
    expect(JSON.parse(kept.get(OWN) ?? "")).toHaveLength(2);
    expect(kept.get(CLASSIC)).toBe(text);
    // One more is saved there, which writes the whole list again.
    there(version("c", 7), Object.fromEntries(Object.entries(version("b", 6)).reverse()), version("a", 5));
    expect(here()).toEqual(["c Older", "b Older", "a Older"]);
  });

  it("does not come back when it is deleted here", () => {
    there(version("b", 6), version("a", 5));
    expect(onlyClassic()).toEqual([]);
    storeSaved(loadSaved().filter((one) => one.id !== "a"));
    expect(here()).toEqual(["b Older"]);
    expect(onlyClassic().map((one) => one.id)).toEqual(["a"]);
    storeSaved([]);
    expect(here()).toEqual([]);
    expect(JSON.parse(kept.get(CLASSIC) ?? "")).toHaveLength(2);
    expect(onlyClassic()).toHaveLength(2);
  });

  it("takes the place of its older version, unless that was changed here", () => {
    there(version("a", 5));
    expect(here()).toEqual(["a Older"]);
    there(version("a", 8, "Newer"));
    expect(here()).toEqual(["a Newer"]);
    const [mine] = loadSaved();
    storeSaved([{ ...mine, updatedAt: 20, spec: { ...mine.spec, title: "Mine" } }]);
    there(version("a", 30, "Theirs"));
    const both = loadSaved();
    expect(both.map((one) => one.spec.title)).toEqual(["Theirs", "Mine"]);
    expect(both.map((one) => [one.name, one.copies])).toEqual([["Old chart", 1], ["Old chart", undefined]]);
    expect(new Set(both.map((one) => one.id)).size).toBe(2);
    // The next version from there lies in the same place.
    there(version("a", 40, "Theirs again"));
    expect(loadSaved().map((one) => [one.id, one.spec.title])).toEqual([[both[0].id, "Theirs again"], ["a", "Mine"]]);
  });

  it("is shown even when there is no room for it, and still does not come back when it is deleted", () => {
    there(version("b", 6), version("a", 5));
    room = (kept.get(CLASSIC)?.length ?? 0) - 10;
    const shown = loadSaved();
    expect(shown.map((one) => one.id)).toEqual(["b", "a"]);
    expect(kept.has(OWN)).toBe(false);
    room = Infinity;
    expect(storeSaved(shown.filter((one) => one.id !== "a"))).toBe(true);
    expect(here()).toEqual(["b Older"]);
  });

  it("can be the open one, unless it is a sample as it came", () => {
    expect(classicDraft()).toBeNull();
    kept.set(CLASSIC_OPEN, JSON.stringify(old));
    expect(normalizeDoc(JSON.parse(classicDraft() ?? "null"))?.name).toBe("Old chart");
    expect(classicDraft()).toBe(classicDraft());
    expect(kept.get(CLASSIC_OPEN)).toBe(JSON.stringify(old));
    kept.set(CLASSIC_OPEN, JSON.stringify(sampleDoc(umbrellas)));
    expect(classicDraft()).toBeNull();
    expect(isUntouchedSample({ ...doc, spec: { ...doc.spec, type: "line" } })).toBe(false);
  });

  it("goes when everything is cleared, and comes back letter by letter", () => {
    there(version("b", 6), version("a", 5));
    kept.set(CLASSIC_OPEN, JSON.stringify(old));
    const [charts, saves, texts] = [loadSaved(), classicSaves(), [kept.get(CLASSIC), kept.get(CLASSIC_OPEN)]];
    forgetCharts();
    expect([OWN, CLASSIC, CLASSIC_OPEN].filter((key) => kept.has(key))).toEqual([]);
    expect(here()).toEqual([]);
    putBackClassic(saves);
    storeSaved(charts.reduce(putBack, loadSaved()));
    expect([kept.get(CLASSIC), kept.get(CLASSIC_OPEN)]).toEqual(texts);
    expect(here()).toEqual(["b Older", "a Older"]);
  });
});

describe("the list of saved charts", () => {
  const as = (id: string, updatedAt: number, title: string): ChartDoc => ({ ...doc, id, updatedAt, spec: { ...doc.spec, title } });

  it("holds one version of each chart, the newest on top", () => {
    const { list, other } = shelve([as("b", 2, "B"), as("a", 1, "A")], as("a", 9, "A now"), 1, new Set());
    expect(list.map((one) => one.spec.title)).toEqual(["A now", "B"]);
    expect(other).toBeNull();
  });

  it("keeps a version that somebody else has saved in the meantime", () => {
    const { list, other } = shelve([as("a", 5, "From the other tab"), as("b", 2, "B")], as("a", 9, "A now"), 1, new Set());
    expect(list.map((one) => one.spec.title)).toEqual(["A now", "From the other tab", "B"]);
    expect(other).toMatchObject({ copies: 1, updatedAt: 5 });
    expect(new Set(list.map((one) => one.id)).size).toBe(3);
    // Not when this page has saved it itself, or when it says the same.
    expect(shelve([as("a", 5, "A")], as("a", 9, "A now"), 1, new Set([5])).list).toHaveLength(1);
    expect(shelve([as("a", 5, "A now")], as("a", 9, "A now"), 1, new Set()).list).toHaveLength(1);
  });

  it("takes a deleted chart back in its place, once", () => {
    const list = [as("c", 3, "C"), as("a", 1, "A")];
    expect(putBack(list, as("b", 2, "B"), 1).map((one) => one.id)).toEqual(["c", "b", "a"]);
    expect(putBack(list, as("b", 2, "B"), 9).map((one) => one.id)).toEqual(["c", "a", "b"]);
    expect(putBack(list, as("a", 7, "A again"), 0)).toBe(list);
  });
});

it("anything that is no chart is left out", () => {
  for (const junk of [null, 5, "chart", [], {}, { data: {} }, { data: { cells: "no" } }]) expect(normalizeDoc(junk)).toBeNull();
  for (const key of [OWN, CLASSIC]) {
    kept = new Map([[key, JSON.stringify([old, null, { broken: true }])]]);
    expect(loadSaved().map((one) => one.id)).toEqual(["old1"]);
    kept = new Map([[key, "{not json"]]);
    expect(loadSaved()).toEqual([]);
  }
});

it("saved charts come back as they were", () => {
  expect(storeSaved([doc])).toBe(true);
  expect(loadSaved()).toEqual([JSON.parse(JSON.stringify(doc))]);
  forgetCharts();
  expect(loadSaved()).toEqual([]);
  expect(kept.size).toBe(0);
});

it("a chart remembers what its headline was written for, and forgets what makes no sense", () => {
  const bakery = findSample("bakery");
  if (!bakery) throw new Error("The sample is gone.");
  const { spec, ...rest } = sampleDoc(bakery);
  expect(spec.checked?.view).toContain(spec.type);
  expect(normalizeDoc(JSON.parse(JSON.stringify({ ...rest, spec })))?.spec.checked).toEqual(spec.checked);
  for (const junk of [5, "facts", {}, { view: 1, sum: "", said: {}, figures: [] }]) expect(normalizeDoc({ ...rest, spec: { ...spec, checked: junk } })?.spec.checked).toBeUndefined();
  expect(normalizeDoc({ ...rest, spec: { ...spec, checked: { view: "", sum: "", said: { "lead:1": { way: 5 } }, figures: [] } } })?.spec.checked?.said).toEqual({});
});

describe("a chart on its way from the front page", () => {
  it("arrives once", () => {
    handOver(doc);
    expect(takeHandover()).toMatchObject({ name: "Rain" });
    expect(takeHandover()).toBeNull();
  });

  it("may be a file, or a chart that the browser will not store", () => {
    const file = new File(["Port,Visits"], "harbour.csv");
    handOver(file);
    expect(takeHandover()).toBe(file);
    expect(takeHandover()).toBeNull();
    const refuse = () => {
      throw new Error("Storage is switched off.");
    };
    vi.stubGlobal("window", { localStorage: { getItem: refuse, setItem: refuse, removeItem: refuse } });
    handOver(doc);
    expect(takeHandover()).toBe(doc);
    expect(takeHandover()).toBeNull();
  });

  it("does not turn up days later", () => {
    kept.set("chartsnap:handover", JSON.stringify({ at: Date.now() - 180_000, doc }));
    expect(takeHandover()).toBeNull();
  });
});
