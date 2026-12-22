import { describe, expect, it } from "vitest";
import { draw, readDoc } from "./draw";
import { focusOf, freeSpot, gapTo, markAt, refocus } from "./pick";
import type { Mark } from "./render";
import { covers } from "./render/placing";
import { findSample, sampleDoc } from "./samples";
import { estimateWidth } from "./svg";

const mark = (key: string, shape: Mark["shape"]): Mark => ({ key, row: 0, col: 1, fill: "#000000", tip: { x: 0, y: 0 }, shape }) as Mark;
const paint = (id: string) => {
  const found = findSample(id);
  if (!found) throw new Error(`No sample ${id}.`);
  const reading = readDoc(sampleDoc(found), "en");
  return { ...reading, scene: draw(reading, estimateWidth) };
};

describe("the distance to a mark", () => {
  it("is nothing on it and grows from its edge", () => {
    const box = mark("a", { kind: "box", x: 10, y: 10, w: 20, h: 40 });
    expect(gapTo(box, { x: 15, y: 30 })).toBe(0);
    expect(gapTo(box, { x: 33, y: 54 })).toBe(5);
    const disc = mark("b", { kind: "disc", x: 0, y: 0, r: 5 });
    expect(gapTo(disc, { x: 3, y: 4 })).toBe(0);
    expect(gapTo(disc, { x: 6, y: 8 })).toBe(5);
    const line = mark("c", { kind: "strip", pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }], width: 4 });
    expect(gapTo(line, { x: 50, y: 12 })).toBe(10);
    const slice = mark("d", { kind: "slice", x: 0, y: 0, r0: 10, r1: 20, a0: 0, a1: Math.PI / 2 });
    expect(gapTo(slice, { x: 10, y: 10 })).toBe(0);
    expect(gapTo(slice, { x: -10, y: -10 })).toBe(Infinity);
  });

  it("decides which mark a pointer means", () => {
    const [a, b] = [mark("a", { kind: "disc", x: 0, y: 0, r: 5 }), mark("b", { kind: "disc", x: 20, y: 0, r: 5 })];
    expect(markAt([a, b], { x: 13, y: 0 }, 6)?.key).toBe("b");
    expect(markAt([a, b], { x: 10, y: 40 }, 6)).toBeNull();
  });
});

describe("a click", () => {
  it("on a bar is about its name", () => {
    const { scene, spec, ds } = paint("bakery");
    const croissant = scene.marks.find((one) => ds.columns[0].raw[one.row] === "Croissant");
    if (!croissant) throw new Error("No bar.");
    expect(focusOf(scene.marks, spec, ds, croissant)).toEqual({ series: [], keys: ["Croissant"] });
  });

  it("on a line is about the whole line", () => {
    const { scene, spec, ds } = paint("revenue");
    const strip = scene.marks.find((one) => one.shape.kind === "strip" && one.col === 3);
    if (!strip) throw new Error("No line.");
    expect(focusOf(scene.marks, spec, ds, strip)).toEqual({ series: [3], keys: [] });
  });

  it("again lets go, and with a modifier key joins others", () => {
    const [a, b] = [{ series: [], keys: ["A"] }, { series: [], keys: ["B"] }];
    expect(refocus(null, a, false)).toEqual(a);
    expect(refocus(a, a, false)).toBeNull();
    expect(refocus(a, b, false)).toEqual(b);
    expect(refocus(a, b, true)).toEqual({ series: [], keys: ["A", "B"] });
    expect(refocus({ series: [], keys: ["A", "B"] }, a, true)).toEqual(b);
  });
});

it("a new note finds an empty place", () => {
  for (const id of ["umbrellas", "revenue", "campaigns"]) {
    const { scene } = paint(id);
    const { plot } = scene;
    if (!plot) throw new Error("No plot.");
    const spot = freeSpot(scene);
    const box = { x: plot.x + (plot.w * spot.x) / 100, y: plot.y + (plot.h * spot.y) / 100, w: plot.w * 0.26, h: plot.h * 0.12 };
    expect(scene.marks.reduce((sum, one) => sum + covers(one, box), 0)).toBeLessThan(0.35);
  }
});
