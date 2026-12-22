import { describe, expect, it } from "vitest";
import { runningSteps } from "./steps";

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

  it("walks past rows without a number", () => {
    expect(runningSteps(["A", "B", "C"], [1, null, 2], false, "Total").map((step) => step.i)).toEqual([0, 2]);
  });
});
