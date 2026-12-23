import { describe, expect, it } from "vitest";
import { blankDoc, datasetOf, dropColumn, dropRow, healSpec, insertColumn, insertRow, takeTable, transposeDoc, writeCells } from "./document";
import { asKind, bestSample, exampleThumb, isKind } from "./examples";
import { tableOf } from "./parse";
import { editSpec } from "./presentation";
import { SAMPLES, findSample, sampleDoc } from "./samples";
import { CHART_TYPES, type ChartDoc } from "./types";

const sample = (id: string): ChartDoc => {
  const found = findSample(id);
  if (!found) throw new Error(`No sample ${id}.`);
  return sampleDoc(found);
};
const boats = tableOf("Boat\tCrew\nGull\t4\nHeron\t6\nTern\t2");

describe("columns", () => {
  const doc: ChartDoc = (() => {
    const base = sample("quarters");
    return {
      ...base,
      data: { ...base.data, sort: { col: 2, dir: "asc" }, filters: [{ id: "f", col: 1, op: "gt", value: "0" }, { id: "g", col: 3, op: "gt", value: "0" }], types: { 3: "number" } },
      spec: { ...base.spec, colors: { 1: "#111122", 3: "#334455" }, focus: { series: [2], keys: [] } },
    };
  })();

  it("move everything that points at them when one goes", () => {
    const { data, spec } = dropColumn(doc, 1);
    expect(data.cells[0]).toEqual(["Quarter", "Costs", "Margin"]);
    expect([spec.x, spec.series, spec.lineSeries]).toEqual([0, [1, 2], [2]]);
    expect(spec.colors).toEqual({ 2: "#334455" });
    expect(spec.focus?.series).toEqual([1]);
    expect(data.sort).toEqual({ col: 1, dir: "asc" });
    expect(data.filters.map((f) => f.col)).toEqual([2]);
    expect(data.types).toEqual({ 2: "number" });
    expect(spec.annotations).toEqual([expect.objectContaining({ kind: "point", series: 2 })]);
  });

  it("take their notes with them", () => {
    expect(dropColumn(doc, 3).spec.annotations).toEqual([]);
  });

  it("make room for a new one", () => {
    const { data, spec } = insertColumn(doc, 1);
    expect(data.cells[0]).toEqual(["Quarter", "", "Revenue", "Costs", "Margin"]);
    expect([spec.x, spec.series, spec.lineSeries]).toEqual([0, [2, 3, 4], [4]]);
    expect(data.sort?.col).toBe(3);
    // And taking it out again gives the same chart.
    const again = dropColumn(insertColumn(doc, 1), 1);
    expect(again.spec).toEqual(doc.spec);
    expect(again.data.cells).toEqual(doc.data.cells);
  });
});

describe("rows and cells", () => {
  it("grow the table when a paste reaches over its edge", () => {
    const { data } = takeTable(blankDoc(), boats).doc;
    const next = writeCells(data, 3, 1, [["9", "blue"], ["7", "red"]]);
    expect(next.cells).toHaveLength(5);
    expect(next.cells[3]).toEqual(["Tern", "9", "blue"]);
    expect(next.cells[4]).toEqual(["", "7", "red"]);
    expect(data.cells[3]).toEqual(["Tern", "2"]);
  });

  it("come and go without moving the marks of the sample to other cells", () => {
    const { data } = sample("umbrellas");
    const longer = insertRow(data, 2);
    expect(longer.cells[2].every((cell) => cell === "")).toBe(true);
    expect(longer.seeded?.[3]).toEqual(data.seeded?.[2]);
    expect(dropRow(longer, 2).cells).toEqual(data.cells);
  });

  it("turn around and back", () => {
    const { doc } = takeTable(blankDoc(), tableOf("Boat\tCrew\tKnots\nGull\t4\t12\nHeron\t6\t9"));
    const turned = transposeDoc(doc);
    expect(turned.data.cells).toEqual([["Boat", "Gull", "Heron"], ["Crew", "4", "6"], ["Knots", "12", "9"]]);
    expect(transposeDoc(turned).data.cells).toEqual(doc.data.cells);
  });
});

describe("another table", () => {
  it("leaves nothing of the sample behind", () => {
    const { name, seededName, spec } = takeTable(sample("tickets"), boats).doc;
    expect([name, seededName]).toEqual(["Untitled chart", true]);
    expect([spec.title, spec.subtitle, spec.source, spec.palette]).toEqual(["", "", "", "desk"]);
    expect(spec.story?.id).toBe("auto");
    expect([spec.x, spec.series]).toEqual([0, [1]]);
  });

  it("keeps what somebody wrote and chose", () => {
    const doc = sample("tickets");
    const own = { ...doc, name: "Harbour", seededName: false, spec: editSpec(doc.spec, { title: "Boats we know", source: "Harbour office", palette: "blues", font: "georgia" }) };
    const { name, spec } = takeTable(own, boats).doc;
    expect(name).toBe("Harbour");
    expect([spec.title, spec.subtitle, spec.source, spec.palette, spec.font]).toEqual(["Boats we know", "", "Harbour office", "blues", "georgia"]);
  });

  it("lends its first and last line to the chart, unless somebody wrote those words", () => {
    const table = tableOf("Visitors at the harbour\n\nMonth\tVisitors\nJan\t10\nFeb\t20\nMar\t30\nSource: harbour office");
    const empty = takeTable(blankDoc(), table);
    expect(empty.doc.spec).toMatchObject({ subtitle: "Visitors at the harbour", source: "Source: harbour office" });
    expect(empty.said).toEqual(["The line above the table is now the subtitle.", "The line below the table is now the source."]);
    const mine = blankDoc();
    const written = takeTable({ ...mine, spec: { ...mine.spec, subtitle: "My words", source: "My source" } }, table);
    expect(written.doc.spec).toMatchObject({ subtitle: "My words", source: "My source" });
    expect(written.said).toEqual(["The line above the table was left out: Visitors at the harbour", "The line below the table was left out: Source: harbour office"]);
  });

  it("goes by the name of its file, and otherwise keeps the name somebody gave the chart", () => {
    const table = tableOf("Month\tVisitors\nJan\t10\nFeb\t20");
    const named = { ...blankDoc(), name: "Harbour", seededName: false, copies: 2 };
    expect(takeTable(named, table).doc).toMatchObject({ name: "Harbour", copies: 2 });
    expect(takeTable(named, table, "visitors").doc).toMatchObject({ name: "visitors", copies: undefined });
    expect(takeTable(blankDoc(), table).doc).toMatchObject({ name: "Untitled chart", seededName: true });
  });

  it("prints its numbers the way it writes them", () => {
    const marks = (doc: ChartDoc, text: string) => takeTable(doc, tableOf(text)).doc.spec.number.separators;
    expect(marks(blankDoc(), "Ort;Umsatz\nKiel;1.250,5\nBonn;980,2")).toBe("1.234,5");
    expect(marks(blankDoc(), "Lieu\tVentes\nLyon\t1 250,5\nLille\t12 980,2")).toBe("1 234,5");
    expect(marks(blankDoc(), "Ort\tUmsatz\nBern\t1’250.50\nBiel\t12’980.20")).toBe("1\u2019234.5");
    expect(marks(blankDoc(), "City\tSales\nPune\t12,34,567\nAgra\t1,20,000")).toBe("12,34,567.8");
    expect(takeTable(sample("europe"), boats).doc.spec.number.separators).toBe("1,234.5");
  });
});

it("a chart whose columns are gone picks new ones", () => {
  const { doc } = takeTable(blankDoc(), boats);
  const ds = datasetOf(doc.data);
  expect(healSpec({ ...doc.spec, x: 7, series: [9] }, ds)).toMatchObject({ x: 0, series: [1] });
  expect(healSpec(doc.spec, ds)).toBe(doc.spec);
});

describe("examples", () => {
  it("show every kind of chart", () => {
    for (const { id } of CHART_TYPES) {
      const doc = asKind(sampleDoc(bestSample(id)), id);
      expect(doc.spec.type).toBe(id);
      expect(exampleThumb(id, 52, 34)).toMatch(/^<svg [\s\S]*(<path|<rect|<circle)/);
    }
    // Pie and bar have no sample of their own. The others are shown by one that was made for them.
    expect(CHART_TYPES.filter(({ id }) => bestSample(id).spec.type !== id).map(({ id }) => id)).toEqual(["bar", "pie"]);
  });

  it("are only opened as a kind that exists", () => {
    expect([isKind("bar"), isKind("bars"), isKind(null)]).toEqual([true, false, false]);
  });

  it("have ids that addresses can name", () => {
    expect(new Set(SAMPLES.map(({ id }) => id)).size).toBe(SAMPLES.length);
    expect(SAMPLES.every(({ id }) => /^[a-z]+$/.test(id))).toBe(true);
  });
});
