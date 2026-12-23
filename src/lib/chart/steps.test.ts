import { describe, expect, it } from "vitest";
import { runningSteps, sumsIn } from "./steps";

describe("the running total of a waterfall", () => {
  it("adds one step after the other and closes with the sum", () => {
    const steps = runningSteps(["In", "Out", "In again"], [100, -30, 5], true, "Total");
    expect(steps.map(({ from, to }) => [from, to])).toEqual([[0, 100], [100, 70], [70, 75], [0, 75]]);
    expect(steps[3]).toMatchObject({ name: "Total", i: -1, total: true });
    expect(runningSteps(["In"], [5], false, "Total")).toHaveLength(1);
  });

  it("knows a last row that already is the total", () => {
    const steps = runningSteps(["In", "Out", "Left"], [100, -30, 70], true, "Total");
    expect(steps).toHaveLength(3);
    expect(steps[2]).toMatchObject({ name: "Left", from: 0, to: 70, total: true });
  });

  it("takes 30 after 10 and 20 for one more step, not for their sum, unless it is told so", () => {
    const ends = (sums: "auto" | "on") => runningSteps(["A", "B", "C"], [10, 20, 30], true, "Total", sums).map(({ from, to }) => [from, to]);
    expect(ends("auto")).toEqual([[0, 10], [10, 30], [30, 60], [0, 60]]);
    expect(ends("on")).toEqual([[0, 10], [10, 30], [0, 30]]);
    // The desk says that there is a choice, and offers none where there is nothing to choose.
    expect(runningSteps(["A", "B", "C"], [10, 20, 30], true, "Total")[2].odd).toBe("step");
    expect([sumsIn(["A", "B", "C"], [10, 20, 30], "auto", 0), sumsIn(["A", "B", "C"], [10, 20, 30], "on", 0), sumsIn(["A", "B", "C"], [10, 20, 31], "auto", 0)]).toEqual([false, true, null]);
  });

  it("goes on from a subtotal instead of adding it again", () => {
    // 10 + 15 = 25, and 25 − 4 − 6 = 15.
    const steps = runningSteps(["Tea", "Cake", "Subtotal", "Rent", "Wages", "Total"], [10, 15, 25, -4, -6, 15], true, "Total");
    expect(steps.map(({ from, to }) => [from, to])).toEqual([[0, 10], [10, 25], [0, 25], [25, 21], [21, 15], [0, 15]]);
  });

  it("notices a total that is none", () => {
    expect(runningSteps(["A", "B", "Total"], [10, 20, 99], false, "Total")[2]).toMatchObject({ total: true, above: 30, odd: "off" });
  });

  it("walks past rows without a number", () => {
    expect(runningSteps(["A", "B", "C"], [1, null, 2], false, "Total").map((step) => step.i)).toEqual([0, 2]);
  });
});
