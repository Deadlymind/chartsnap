export interface Step {
  name: string;
  /** Place in the data, or -1 for the bar that closes the chart. */
  i: number;
  from: number;
  to: number;
  total: boolean;
}

/** Adds the rows up one after the other. A last row that already holds the sum becomes the total. */
export function runningSteps(names: string[], values: (number | null)[], closing: boolean, totalName: string): Step[] {
  const rows = values.map((v, i) => ({ v, i })).filter((row): row is { v: number; i: number } => row.v !== null);
  const steps: Step[] = [];
  let sum = 0;
  let closed = false;
  rows.forEach(({ v, i }, k) => {
    const isLast = k === rows.length - 1;
    if (isLast && k >= 2 && Math.abs(v - sum) <= Math.max(Math.abs(v), Math.abs(sum)) * 1e-6 + 1e-9) {
      steps.push({ name: names[i], i, from: 0, to: v, total: true });
      closed = true;
      return;
    }
    steps.push({ name: names[i], i, from: sum, to: sum + v, total: false });
    sum += v;
  });
  if (closing && !closed && steps.length > 0) steps.push({ name: totalName, i: -1, from: 0, to: sum, total: true });
  return steps;
}
