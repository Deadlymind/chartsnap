"use client";
import { useRef, type PointerEvent } from "react";
import { inkOn } from "@/lib/chart/palettes";
import type { Mark, Scene } from "@/lib/chart/render";

interface Props {
  scene: Scene;
  /** Which way the values run in this kind of chart. */
  onStart: () => void;
  onPull: (row: number, value: number) => void;
  onEnd: () => void;
}

/** Tops of bars and points of lines that can be pulled to another value. The table beside the chart does the same by keyboard. */
export function Grips({ scene, onStart, onPull, onEnd }: Props) {
  const pulling = useRef<number | null>(null);
  const { axis } = scene;
  if (!axis) return null;
  const upright = axis.dir === "y";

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
    const long = box ? (upright ? box.h : box.w) : 0;
    const area = box
      ? upright
        ? { x: box.x, y: box.y - 22, width: box.w, height: 22 + Math.min(34, Math.max(22, box.h)) }
        : { x: box.x + box.w - Math.min(34, Math.max(22, box.w)), y: box.y, width: 22 + Math.min(34, Math.max(22, box.w)), height: box.h }
      : { x: tip.x - 24, y: tip.y - 24, width: 48, height: 48 };
    const middle = box ? (upright ? box.x + box.w / 2 : box.y + box.h / 2) : 0;
    const half = box ? Math.min(13, (upright ? box.w : box.h) * 0.28) : 0;
    const notch = (depth: number) => (upright ? { x1: middle - half, x2: middle + half, y1: tip.y + depth, y2: tip.y + depth } : { x1: tip.x - depth, x2: tip.x - depth, y1: middle - half, y2: middle + half });
    return (
      <g key={mark.key} className="grip" data-way={upright ? "y" : "x"}>
        {box ? (
          long > 34 ? (
            <g stroke={inkOn(mark.fill)} strokeWidth="2">
              <line {...notch(9)} />
              <line {...notch(14)} />
            </g>
          ) : null
        ) : (
          <circle cx={tip.x} cy={tip.y} r="7" fill="var(--ground)" stroke={mark.fill} strokeWidth="3.5" />
        )}
        <rect
          {...area}
          fill="transparent"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            pulling.current = mark.row;
            onStart();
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
