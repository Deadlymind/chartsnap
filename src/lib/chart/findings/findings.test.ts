import { describe, expect, it } from "vitest";
import { AUTO_STORY, blankDoc, datasetOf, takeTable } from "../document";
import { readDoc } from "../draw";
import { tableOf } from "../parse";
import { SAMPLES, findSample, sampleDoc } from "../samples";
import { switchType } from "../switch";
import type { ChartDoc, ChartSpec, ChartType } from "../types";
import { findStories, notesOf, pickStory, tellStory } from "./index";

/** A chart of somebody's own numbers. */
function from(text: string, spec: Partial<ChartSpec> = {}): ChartDoc {
  const { doc } = takeTable(blankDoc(), tableOf(text));
  return { ...doc, spec: { ...doc.spec, ...spec } };
}
const told = (doc: ChartDoc) => findStories(datasetOf(doc.data), doc.spec);
const ids = (doc: ChartDoc) => told(doc).map((finding) => finding.id);
/** What a chart of this kind says about the table, in the order of its weight. */
function says(type: ChartType, rows: (string | number)[][], spec: Partial<ChartSpec> = {}) {
  const doc = from(rows.map((row) => row.join("\t")).join("\n"));
  return told({ ...doc, spec: { ...doc.spec, ...switchType(doc.spec, datasetOf(doc.data), type), ...spec } });
}
const titles = (found: ReturnType<typeof told>) => found.map((finding) => finding.title);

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

describe("nothing is claimed that the table does not say", () => {
  it("adds up rows of one name before it speaks of their share", () => {
    // 30 + 10 of 60 are two thirds.
    const [first, ...others] = says("bar", [["City", "Sales"], ["Leeds", 30], ["York", 20], ["Leeds", 10]]);
    expect([first.title, first.proof]).toEqual(["Leeds made up 67% of the total", "40 of 60."]);
    expect(first.focus.keys).toEqual(["Leeds (1)", "Leeds (2)"]);
    expect(titles(others).join(" ")).not.toContain("50%");
    // Percentages of the same city cannot be added.
    expect(says("bar", [["City", "Score"], ["Leeds", "30%"], ["York", "20%"], ["Leeds", "10%"]])).toEqual([]);
  });

  it("keeps the two years of a table apart", () => {
    const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
    const rows = [100, 200].flatMap((base, year) => months.map((month, i) => [2024 + year, month, base + i]));
    const [first] = says("column", [["Year", "Month", "Visits"], ...rows]);
    // The averages of 100 to 111 and of 200 to 211.
    expect([first.title, first.proof]).toEqual(["Visits nearly doubled after December 2024", "The average was 105.5 up to December 2024 and 205.5 from then on."]);
    expect(first.focus.keys).toEqual(months.map((month) => `${month} 2025`));
  });

  it("finds no record among equals", () => {
    const found = titles(says("column", [["Month", "Sales"], ["Jan", 10], ["Feb", 30], ["Mar", 12], ["Apr", 30], ["May", 11]]));
    expect(found.join(" ")).not.toMatch(/peaked|top/);
    expect(says("pie", [["Fruit", "Sold"], ["Pears", 10], ["Apples", 10], ["Figs", 10], ["Kiwis", 10]])).toEqual([]);
  });

  it("sees a break where a value or a month is missing", () => {
    const gap = titles(says("line", [["Month", "Sales"], ["Jan", 10], ["Feb", 12], ["Mar", 14], ["Apr", ""], ["May", 18], ["Jun", 20], ["Jul", 22]]));
    expect(gap.join(" ")).not.toContain("without a break");
    const month = titles(says("line", [["Month", "Sales"], ["2025-01", 10], ["2025-02", 12], ["2025-03", 14], ["2025-05", 58], ["2025-06", 60], ["2025-07", 62], ["2025-08", 64], ["2025-09", 66]]));
    expect(month).toContain("Sales rose without a break from May 2025 to September 2025");
    // From March to May two months went by, so 44 is no step from one month to the next.
    expect(month.join(" ")).not.toContain("+44");
  });

  it("measures a change of percentages in points", () => {
    const pairs = says("slope", [["Region", "2024", "2025"], ["North", "20%", "30%"], ["South", "40%", "41%"], ["East", "10%", "11%"], ["West", "50%", "45%"]]);
    expect(titles(pairs)).toContain("North grew the most: +10 points");
    expect(titles(pairs)).toContain("West fell the most: \u22125 points");
    const [first] = says("line", [["Month", "Rate"], ["Jan", "20%"], ["Feb", "21%"], ["Mar", "20%"], ["Apr", "31%"], ["May", "32%"], ["Jun", "33%"]]);
    // (31 + 32 + 33) / 3 − (20 + 21 + 20) / 3 = 11.67.
    expect(first.title).toBe("Rate rose 11.7 points after March");
  });

  it("finds the lowest share among all columns, and prints it as the chart does", () => {
    // 600 of 1,000. The small column belongs to the whole.
    const [first] = says("column", [["Shop", "Big", "Small"], ["One", 800, 100], ["Two", 600, 400], ["Three", 900, 50]], { stack: "percent" });
    expect([first.title, first.proof]).toEqual(["Lowest share of Big: Two, 60%", "The shares of Big run from 60% to 95%."]);
    // 800 + 130 + 20 = 950, more than 901 and 907.
    expect(titles(says("column", [["Shop", "Big", "Mid", "Small"], ["One", 800, 130, 20], ["Two", 600, 300, 1], ["Three", 900, 5, 2]], { stack: "stacked" }))[0]).toBe("One had the highest total: 950");
  });

  it("starts a race only where the lines start apart", () => {
    const found = titles(says("line", [["Month", "A", "B", "C"], ["Jan", 10, 10, 10], ["Feb", 12, 11, 10], ["Mar", 14, 11, 10], ["Apr", 20, 12, 10]]));
    expect(found.join(" ")).not.toMatch(/last to first|start to finish/);
    expect(found).toContain("C stayed at 10 from January to April");
  });

  it("counts the results of a histogram", () => {
    // Four of the six faces of a die.
    const rolls = Array.from({ length: 120 }, (_, i) => [(i % 6) + 1]);
    expect(titles(says("histogram", [["Roll"], ...rolls]))[0]).toBe("67% of the results fell between 2 and 5");
    expect(titles(says("histogram", [["Score"], ...[5, 5, 5, 5, 5, 5, 5, 5, 1, 9].map((v) => [v])]))[0]).toBe("80% of the results were exactly 5");
  });

  it("never gives a tiny difference as 0", () => {
    const [, second] = says("scatter", [["P", "X", "Y"], ["a", 1, 2], ["b", 2, 4], ["c", 3, 6], ["d", 4, 8.3], ["e", 5, 10], ["f", 6, 12], ["g", 7, 14]], { x: 1, series: [2], label: 0 });
    expect([second.title, second.proof]).toEqual(["d beat the trend by 0.26", "The trend line expects 8.04. The real value is 8.3."]);
    const grams = says("column", [["Item", "Weight"], ["A", 0.0000012], ["B", 0.0000034], ["C", 0.0000021]]);
    expect(titles(grams)).toContain("B came out on top with 0.0000034");
    expect(grams.find((finding) => finding.title.startsWith("A came last"))?.proof).toBe("The middle value is 0.0000021.");
  });

  it("follows the steps of a waterfall in the order of the table", () => {
    const [first] = says("waterfall", [["Step", "Sum"], ["Start", 100], ["Sales", 20], ["Rent", -30], ["Tax", -5]]);
    expect([first.title, first.proof]).toEqual(["Rent took away the most: \u221230", "It took the running total from 120 to 90."]);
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
