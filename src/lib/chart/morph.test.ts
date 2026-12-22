import { describe, expect, it } from "vitest";
import { draw, readDoc } from "./draw";
import { asKind } from "./examples";
import { POINTS, between, outlineOf, pairMarks, pathOf, pointOutline, settle, standingOf } from "./morph";
import { findSample, sampleDoc } from "./samples";
import { estimateWidth } from "./svg";
import { CHART_TYPES } from "./types";

const umbrellas = findSample("umbrellas");
if (!umbrellas) throw new Error("The sample is gone.");
const doc = sampleDoc(umbrellas);
const marks = (type: (typeof CHART_TYPES)[number]["id"]) => draw(readDoc(asKind(doc, type), "en"), estimateWidth).marks;

it("reads every kind of mark as the same number of points", () => {
  for (const { id } of CHART_TYPES) {
    for (const mark of marks(id)) {
      const outline = outlineOf(mark.shape);
      expect(outline).toHaveLength(POINTS * 2);
      expect(outline.every(Number.isFinite)).toBe(true);
    }
  }
});

it("goes from one outline to the other", () => {
  const box = outlineOf({ kind: "box", x: 0, y: 0, w: 10, h: 20 });
  const spot = pointOutline({ x: 100, y: 100 });
  expect([...between(box, spot, 0)]).toEqual([...box]);
  expect([...between(box, spot, 1)]).toEqual([...spot]);
  expect(between(box, spot, 0.5)[0]).toBe(50);
  expect(pathOf(box)).toMatch(/^M0 0L[\d.L\s]+Z$/);
});

describe("two drawings", () => {
  it("are paired by the rows of the table", () => {
    const pairs = pairMarks(standingOf(marks("column")), marks("donut"));
    expect(pairs).toHaveLength(8);
    expect(pairs.every((pair) => pair.fade === null)).toBe(true);
  });

  it("let marks without a partner come and go", () => {
    const all = marks("column");
    const fewer = all.slice(0, 5);
    expect(pairMarks(standingOf(all), fewer).filter((pair) => pair.fade === "out")).toHaveLength(3);
    const grown = pairMarks(standingOf(fewer), all).filter((pair) => pair.fade === "in");
    expect(grown).toHaveLength(3);
    // They grow out of the place where they belong.
    expect(grown[0].from[0]).toBe(all[5].tip.x);
  });

  it("of different sizes start at the same scale", () => {
    const all = marks("column");
    const [pair] = pairMarks(standingOf(all), all, 0.5);
    expect(pair.from[0]).toBeCloseTo(pair.to[0] / 2, 6);
  });
});

it("settles without overshooting", () => {
  expect([settle(0), settle(1)]).toEqual([0, 1]);
  const steps = Array.from({ length: 11 }, (_, i) => settle(i / 10));
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
});
