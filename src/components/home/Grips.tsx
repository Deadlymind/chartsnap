"use client";
import { useRef, type PointerEvent } from "react";
import type { Mark, Scene } from "@/lib/chart/render";

interface Props {
  scene: Scene;
  /** The numbers of the table as they stand there, one for each row. */
  texts: string[];
  /** The data row whose grip shows, because its number is being typed or pulled. */
  near: number | null;
  onStart: (row: number) => void;
  onPull: (row: number, value: number) => void;
  onEnd: () => void;
}

/** Two arrowheads, 15 pixels tall, around the middle. */
const ARROWS = "M0-7.5 4.6-2h-9.2ZM0 7.5 4.6 2h-9.2Z";

/**
 * Tops of bars and points of lines that can be pulled to another value. One bar, the longest, shows
 * its handle at rest; the others show theirs, with their number, under the pointer. The table beside
 * the chart does the same by keyboard.
 */
export function Grips({ scene, texts, near, onStart, onPull, onEnd }: Props) {
  const pulling = useRef<number | null>(null);
  const { axis } = scene;
  if (!axis) return null;
  const upright = axis.dir === "y";
  const reach = (mark: Mark) => (upright ? -mark.tip.y : mark.tip.x);
  const longest = scene.marks.reduce<Mark | null>((best, mark) => (mark.shape.kind === "box" && (!best || reach(mark) > reach(best)) ? mark : best), null);

  const pull = (event: PointerEvent<SVGRectElement>, mark: Mark) => {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const at = upright ? point.y : point.x;
    const value = axis.min + ((at - axis.from) / (axis.to - axis.from)) * (axis.max - axis.min);
    onPull(mark.row, Math.round(Math.min(axis.max, Math.max(axis.min, value))));
  };
  const stop = () => {
    if (pulling.current === null) return;
    pulling.current = null;
    onEnd();
  };

  return scene.marks.map((mark) => {
    const { shape, tip } = mark;
    const box = shape.kind === "box" ? shape : null;
    const text = texts[mark.row] ?? "";
    // The handle sits on the end of the bar and never covers it.
    const width = 34 + text.length * 8.6;
    const half = width / 2;
    const off = box ? 13 : 23;
    // Below zero a bar hangs down, or runs to the left, and its end is on the other side.
    const below = box !== null && (upright ? box.h > 1 && tip.y > box.y + box.h / 2 : box.w > 1 && tip.x < box.x + box.w / 2);
    const way = below ? -1 : 1;
    const hold = upright
      ? { x: Math.min(Math.max(tip.x, half + 1), scene.width - half - 1), y: Math.min(Math.max(tip.y - off * way, 13), scene.height - 13) }
      : { x: Math.min(Math.max(tip.x + (box ? (half + 3) * way : 0), half + 1), scene.width - half - 1), y: tip.y - (box ? 0 : off) };
    const deep = box ? Math.min(34, Math.max(22, upright ? box.h : box.w)) : 0;
    const area = box
      ? upright
        ? { x: box.x, y: below ? box.y + box.h - deep : box.y - 26, width: box.w, height: 26 + deep }
        : { x: below ? box.x - 26 : box.x + box.w - deep, y: box.y, width: 26 + deep, height: box.h }
      : { x: tip.x - 24, y: tip.y - 24, width: 48, height: 48 };
    return (
      <g key={mark.key} className="grip" data-way={upright ? "y" : "x"} data-near={near === mark.row || undefined} data-rest={mark === longest || undefined}>
        {box ? null : <circle cx={tip.x} cy={tip.y} r="7" fill="var(--ground)" stroke={mark.fill} strokeWidth="3.5" />}
        {box ? (
          <g className="knob" transform={upright ? `translate(${tip.x} ${tip.y - 13 * way})` : `translate(${tip.x + 13 * way} ${tip.y}) rotate(90)`}>
            <rect x="-11" y="-11" width="22" height="22" />
            <path d={ARROWS} />
          </g>
        ) : null}
        <g className="knob" data-full="" transform={`translate(${hold.x} ${hold.y})`}>
          <rect x={-half} y="-12" width={width} height="24" />
          <path d={ARROWS} transform={`translate(${13 - half} 0)${upright ? "" : " rotate(90)"}`} />
          <text x="7" y="5.5" textAnchor="middle">
            {text}
          </text>
        </g>
        <rect
          {...area}
          className="pull"
          fill="transparent"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            pulling.current = mark.row;
            onStart(mark.row);
          }}
          onPointerMove={(event) => {
            if (pulling.current === mark.row) pull(event, mark);
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
        />
      </g>
    );
  });
}
