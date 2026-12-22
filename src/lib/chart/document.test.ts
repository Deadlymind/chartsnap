import { describe, expect, it } from "vitest";
import { blankDoc, datasetOf, dropColumn, dropRow, healSpec, insertColumn, insertRow, replaceData, transposeDoc, writeCells } from "./document";
import { asKind, bestSample, exampleThumb, isKind } from "./examples";
import { parseDelimited } from "./parse";
import { editSpec } from "./presentation";
import { SAMPLES, findSample, sampleDoc } from "./samples";
import { CHART_TYPES, type ChartDoc } from "./types";

const sample = (id: string): ChartDoc => {
  const found = findSample(id);
  if (!found) throw new Error(`No sample ${id}.`);
  return sampleDoc(found);
};
const boats = parseDelimited("Boat\tCrew\nGull\t4\nHeron\t6\nTern\t2");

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
    const { data } = replaceData(blankDoc(), boats);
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
    const doc = replaceData(blankDoc(), parseDelimited("Boat\tCrew\tKnots\nGull\t4\t12\nHeron\t6\t9"));
    const turned = transposeDoc(doc);
    expect(turned.data.cells).toEqual([["Boat", "Gull", "Heron"], ["Crew", "4", "6"], ["Knots", "12", "9"]]);
    expect(transposeDoc(turned).data.cells).toEqual(doc.data.cells);
  });
});

describe("another table", () => {
  it("leaves nothing of the sample behind", () => {
    const { name, seededName, spec } = replaceData(sample("tickets"), boats);
    expect([name, seededName]).toEqual(["Untitled chart", true]);
    expect([spec.title, spec.subtitle, spec.source, spec.palette]).toEqual(["", "", "", "desk"]);
    expect(spec.story?.id).toBe("auto");
    expect([spec.x, spec.series]).toEqual([0, [1]]);
  });

  it("keeps what somebody wrote and chose", () => {
    const doc = sample("tickets");
    const own = { ...doc, name: "Harbour", seededName: false, spec: editSpec(doc.spec, { title: "Boats we know", source: "Harbour office", palette: "blues", font: "georgia" }) };
    const { name, spec } = replaceData(own, boats);
    expect(name).toBe("Harbour");
    expect([spec.title, spec.subtitle, spec.source, spec.palette, spec.font]).toEqual(["Boats we know", "", "Harbour office", "blues", "georgia"]);
  });

  it("prints its numbers the way it writes them", () => {
    expect(replaceData(blankDoc(), parseDelimited("Ort;Umsatz\nKiel;1.250,5\nBonn;980,2")).spec.number.separators).toBe("1.234,5");
    expect(replaceData(sample("europe"), boats).spec.number.separators).toBe("1,234.5");
  });
});

it("a chart whose columns are gone picks new ones", () => {
  const doc = replaceData(blankDoc(), boats);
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
