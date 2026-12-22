import { describe, expect, it } from "vitest";
import { AUTO_STORY, blankDoc, datasetOf, replaceData } from "../document";
import { readDoc } from "../draw";
import { parseDelimited } from "../parse";
import { SAMPLES, findSample, sampleDoc } from "../samples";
import type { ChartDoc, ChartSpec } from "../types";
import { findStories, notesOf, pickStory, tellStory } from "./index";

/** A chart of somebody's own numbers. */
function from(text: string, spec: Partial<ChartSpec> = {}): ChartDoc {
  const doc = replaceData(blankDoc(), parseDelimited(text));
  return { ...doc, spec: { ...doc.spec, ...spec } };
}
const told = (doc: ChartDoc) => findStories(datasetOf(doc.data), doc.spec);
const ids = (doc: ChartDoc) => told(doc).map((finding) => finding.id);

describe("the umbrella chart", () => {
  const umbrellas = findSample("umbrellas");
  if (!umbrellas) throw new Error("The sample is gone.");
  const doc = sampleDoc(umbrellas);

  it("finds the jump and proves it with the two averages", () => {
    const [first] = told(doc);
    expect(first.title).toBe("Umbrella sales doubled after March");
    // (38 + 42 + 45) / 3 and (81 + 88 + 79 + 92 + 86) / 5
    expect(first.proof).toContain("41.7");
    expect(first.proof).toContain("85.2");
    expect(first.notes.map((note) => note.kind)).toEqual(["mean", "mean"]);
  });

  it("rewrites the headline when a number changes", () => {
    const cells = doc.data.cells.map((row, i) => (i === 8 ? [row[0], "300"] : row));
    const { spec } = readDoc({ ...doc, data: { ...doc.data, cells } }, "en");
    expect(spec.title).not.toBe("Umbrella sales doubled after March");
    expect(spec.title).toMatch(/\w+ \w+/);
    expect(spec.title).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe("findings of every sample", () => {
  it.each(SAMPLES.map((sample) => [sample.id, sample] as const))("%s", (_, sample) => {
    const doc = sampleDoc(sample);
    const { ds, spec } = readDoc(doc, "en");
    const found = findStories(ds, spec);
    expect(found.length).toBeGreaterThan(0);
    expect(found.map((f) => f.score)).toEqual(found.map((f) => f.score).sort((a, b) => b - a));
    expect(new Set(found.map((f) => f.title)).size).toBe(found.length);
    for (const finding of found) {
      expect(`${finding.title} ${finding.proof}`).not.toMatch(/NaN|undefined|Infinity|null|\{|\}/);
      expect(finding.title.length).toBeGreaterThan(5);
      expect(finding.title.endsWith(".")).toBe(false);
      for (const col of finding.focus.series) expect(ds.columns[col]?.type).toBe("number");
      for (const note of notesOf(finding)) expect(JSON.stringify(note)).not.toMatch(/NaN|undefined/);
    }
  });
});

describe("numbers of your own", () => {
  it("speak of a record, a leader and a share", () => {
    const tally = told(from("Pie\tSold\nApple\t80\nCherry\t12\nLemon\t8", { type: "pie" }));
    expect(tally[0].title).toMatch(/Apple/);
    expect(tally.some((f) => f.title.includes("80%"))).toBe(true);
  });

  it("do not call nearly everything everything", () => {
    const titles = (text: string) => told(from(text)).map((finding) => finding.title);
    expect(titles("Quarter\tTeaspoons\nQ1 2024\t1,200\nQ2 2024\t940\nQ3 2024\t610\nQ4 2024\t85\nQ1 2025\t3")[0]).toBe("Teaspoons fell 99.8% from Q1 2024 to Q1 2025");
    expect(titles("Found\tItems\nUmbrellas\t1,200\nSingle gloves\t2,300\nPairs of gloves\t12\nTrombones\t3")).toContain("The top 2 made up 99.6% of the total");
  });

  it("name the runner-up in words", () => {
    const proof = (pears: number) => told(from(`Fruit\tSold\nPears\t${pears}\nApples\t100\nFigs\t90\nPlums\t80`)).find((finding) => finding.id.startsWith("lead"))?.proof;
    expect(proof(150)).toBe("50% more than Apples, which came second.");
    expect(proof(199)).toBe("Nearly twice as much as Apples, which came second.");
    expect(proof(200)).toBe("Twice as much as Apples, which came second.");
    expect(proof(320)).toBe("3.2 times as much as Apples, which came second.");
  });

  it("find the place where one line overtakes the other", () => {
    const race = told(from("Year\tTrams\tBuses\n2018\t10\t40\n2019\t18\t38\n2020\t26\t35\n2021\t37\t33\n2022\t48\t30\n2023\t55\t28", { type: "line" }));
    expect(race.some((f) => /Trams/.test(f.title) && /Buses/.test(f.title) && /2021/.test(`${f.title} ${f.proof}`))).toBe(true);
  });

  it("find a relation in a scatter chart and give its strength", () => {
    const rows = Array.from({ length: 12 }, (_, i) => `P${i}\t${i * 3 + 1}\t${100 - i * 7 + (i % 3)}`).join("\n");
    const found = told(from(`Place\tRain\tVisitors\n${rows}`, { type: "scatter", x: 1, series: [2], label: 0 }));
    expect(found[0].proof).toMatch(/R²|r /);
  });

  it("have nothing to say about flat, empty or single numbers, and do not fail", () => {
    for (const text of ["A\tB\nx\t5\ny\t5\nz\t5", "A\tB\nx\t5", "A\tB\nx\t\ny\t", "A\tB\nx\tn/a\ny\t0", "A\tB\tC\nx\t0\t0\ny\t0\t0"]) {
      for (const type of ["column", "line", "pie", "histogram", "waterfall", "scatter", "heatmap", "slope", "multiples"] as const) {
        for (const finding of told(from(text, { type }))) expect(`${finding.title} ${finding.proof}`).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });
});

describe("a story", () => {
  const doc = from("Month\tCakes\nJan\t10\nFeb\t11\nMar\t10\nApr\t30\nMay\t31\nJun\t32");

  it("goes on with the strongest finding when the chosen one is gone", () => {
    const found = told(doc);
    expect(pickStory(found, "auto")).toBe(found[0]);
    expect(pickStory(found, "no such finding")).toBe(found[0]);
    expect(pickStory(found, found[1].id)).toBe(found[1]);
    expect(pickStory([], "auto")).toBeNull();
  });

  it("writes only what it is asked to write", () => {
    const found = told(doc);
    const spec = { ...doc.spec, title: "My own words", story: { ...AUTO_STORY, title: false, mark: false } };
    const after = tellStory(spec, found);
    expect(after.title).toBe("My own words");
    expect(after.focus).toEqual(found[0].focus);
    expect(after.annotations).toEqual([]);
    expect(tellStory({ ...spec, story: null }, found)).toEqual({ ...spec, story: null });
  });

  it("keeps its id when the numbers move a little", () => {
    const moved = { ...doc, data: { ...doc.data, cells: doc.data.cells.map((row, i) => (i === 6 ? ["Jun", "35"] : row)) } };
    expect(ids(moved)[0]).toBe(ids(doc)[0]);
  });
});
