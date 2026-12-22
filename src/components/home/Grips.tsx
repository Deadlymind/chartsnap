"use client";
import { useRef, type PointerEvent } from "react";
import type { Mark, Scene } from "@/lib/chart/render";

interface Props {
  scene: Scene;
  /** The data row whose grip shows, because its number is being typed or pulled. */
  near: number | null;
  onStart: (row: number) => void;
  onPull: (row: number, value: number) => void;
  onEnd: () => void;
}

/**
 * Tops of bars and points of lines that can be pulled to another value. One bar, the longest, shows
 * its grip at rest; the others show theirs under the pointer. The table beside the chart does the
 * same by keyboard.
 */
export function Grips({ scene, near, onStart, onPull, onEnd }: Props) {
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
    onPull(mark.row, Math.round(Math.min(axis.max, Math.max(0, value))));
  };
  const stop = () => {
    if (pulling.current === null) return;
    pulling.current = null;
    onEnd();
  };

  return scene.marks.map((mark) => {
    const { shape, tip } = mark;
    const box = shape.kind === "box" ? shape : null;
    const area = box
      ? upright
        ? { x: box.x, y: box.y - 22, width: box.w, height: 22 + Math.min(34, Math.max(22, box.h)) }
        : { x: box.x + box.w - Math.min(34, Math.max(22, box.w)), y: box.y, width: 22 + Math.min(34, Math.max(22, box.w)), height: box.h }
      : { x: tip.x - 24, y: tip.y - 24, width: 48, height: 48 };
    return (
      <g key={mark.key} className="grip" data-way={upright ? "y" : "x"} data-near={near === mark.row || undefined} data-rest={mark === longest || undefined}>
        {box ? (
          <g className="knob" transform={`translate(${tip.x} ${tip.y})${upright ? "" : " rotate(90)"}`}>
            <rect x="-11" y="-11" width="22" height="22" />
            <path d="M0-7.5 4.6-2h-9.2ZM0 7.5 4.6 2h-9.2Z" />
          </g>
        ) : (
          <circle cx={tip.x} cy={tip.y} r="7" fill="var(--ground)" stroke={mark.fill} strokeWidth="3.5" />
        )}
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
