import type { ChartSpec } from "./types";
import { addsUp, isResult, isTotal } from "./totals";

export interface Step {
  name: string;
  /** Place in the data, or -1 for the bar that closes the chart. */
  i: number;
  from: number;
  to: number;
  total: boolean;
  /** The sum of the rows above it. */
  above: number;
  /**
   * What the reader has to know: that a row is drawn as a total only because it holds the sum of those above it,
   * that it holds that sum and is still drawn as one more step, or that it is called a total and is none.
   */
  odd?: "total" | "step" | "off";
}

/** Whether a table has rows that hold the sum of those above them, and whether they are drawn as totals. Null without such rows. */
export function sumsIn(names: string[], values: (number | null)[], sums: ChartSpec["sums"], decimals: number): boolean | null {
  const has = (how: ChartSpec["sums"]) => runningSteps(names, values, false, "", how, decimals).some((step) => step.total);
  return has("on") ? has(sums) : null;
}

/**
 * Adds the rows up one after the other. A row that already holds the sum so far is a total, and nothing is counted twice:
 * by its name, or because the numbers above it also went down. 10, 20 and 30 alone are three steps to 60.
 */
export function runningSteps(names: string[], values: (number | null)[], closing: boolean, totalName: string, sums: ChartSpec["sums"] = "auto", decimals = 0): Step[] {
  const steps: Step[] = [];
  let sum = 0;
  let fell = false;
  values.forEach((v, i) => {
    if (v === null) return;
    const name = names[i] ?? "";
    const count = steps.length;
    const named = isTotal(name) && count > 0;
    const equal = count >= 2 && Math.abs(v - sum) <= Math.max(Math.abs(v), Math.abs(sum)) * 1e-6 + 1e-9;
    const result = isResult(name) && count >= 2 && addsUp(v, count, sum, decimals) && Math.abs(v - sum) <= Math.abs(sum) * 0.01;
    const total = sums !== "off" && (named || result || (equal && (sums === "on" || fell)));
    const odd = total ? (named || result ? (addsUp(v, count, sum, decimals) ? undefined : "off") : sums === "auto" && v !== 0 ? "total" : undefined) : equal && sums === "auto" && v !== 0 ? "step" : undefined;
    steps.push({ name, i, from: total ? 0 : sum, to: total ? v : sum + v, total, above: sum, ...(odd && { odd }) });
    sum = total ? v : sum + v;
    fell ||= v < 0;
  });
  if (closing && steps.length > 0 && !steps[steps.length - 1].total) steps.push({ name: totalName, i: -1, from: 0, to: sum, total: true, above: sum });
  return steps;
}
