/** A pie lying on its back, and how much more ink its front slice gets than it deserves. */
import { r2 } from "./render/shapes";

export interface TiltedSlice {
  /** Share of the data, 0 to 1. */
  share: number;
  /** Share of the coloured area on the page, 0 to 1. */
  ink: number;
  top: string;
  /** The visible part of the side wall, or "" at the back. */
  wall: string;
  /** Middle of the slice on its upper face. */
  x: number;
  y: number;
}

const TURN = Math.PI * 2;

/**
 * `tilt` is in degrees: 0 looks straight down, 90 along the table. Angles run clockwise on the
 * screen from three o'clock, so the front of the pie lies between 0 and 180 degrees.
 */
export function tiltedPie(shares: number[], o: { cx: number; cy: number; radius: number; depth: number; tilt: number; from: number }): TiltedSlice[] {
  const lean = (o.tilt * Math.PI) / 180;
  const ry = o.radius * Math.cos(lean);
  const h = o.depth * Math.sin(lean);
  const total = shares.reduce((sum, v) => sum + v, 0);
  const at = (a: number, drop = 0) => `${r2(o.cx + Math.cos(a) * o.radius)} ${r2(o.cy + Math.sin(a) * ry + drop)}`;
  const surface = Math.PI * o.radius * ry + 2 * o.radius * h;
  let angle = (o.from * Math.PI) / 180;
  return shares.map((v) => {
    const share = total > 0 ? v / total : 0;
    const a0 = angle;
    const a1 = angle + share * TURN;
    angle = a1;
    const middle = (a0 + a1) / 2;
    let wall = "";
    let width = 0;
    // The front may be reached in this turn or, for slices that cross three o'clock, in the next.
    for (const turn of [-TURN, 0, TURN]) {
      const b0 = Math.max(a0, turn);
      const b1 = Math.min(a1, turn + Math.PI);
      if (b1 - b0 <= 1e-9 || h < 0.01) continue;
      width += Math.abs(Math.cos(b0) - Math.cos(b1)) * o.radius;
      wall += `M${at(b0)}A${r2(o.radius)} ${r2(ry)} 0 0 1 ${at(b1)}L${at(b1, h)}A${r2(o.radius)} ${r2(ry)} 0 0 0 ${at(b0, h)}Z`;
    }
    return {
      share,
      ink: (share * Math.PI * o.radius * ry + width * h) / surface,
      top: `M${r2(o.cx)} ${r2(o.cy)}L${at(a0)}A${r2(o.radius)} ${r2(ry)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${at(a1)}Z`,
      wall,
      x: o.cx + Math.cos(middle) * o.radius * 0.62,
      y: o.cy + Math.sin(middle) * ry * 0.62,
    };
  });
}

/** How many times as tall one bar looks as another when the axis starts at `start`. */
export const seenRatio = (small: number, large: number, start: number) => (large - start) / (small - start);
