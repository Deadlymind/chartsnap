"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { svgInteractive } from "@/lib/chart/export";
import type { Hit, Scene } from "@/lib/chart/render";
import type { FontId } from "@/lib/chart/types";
import { Mover } from "./mover";
import "./chart.css";

/** The server renders with an effect that does nothing there. */
const useBrowserLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

interface Props {
  scene: Scene;
  font: FontId;
  /** Milliseconds for the way to the next drawing, or 0 to change at once. */
  motion?: number;
  /** Show values on hover and with the arrow keys. */
  readable?: boolean;
  className?: string;
  /** Drawn above the chart, in its coordinates. */
  children?: ReactNode;
}

interface Shown {
  index: number;
  x: number;
  y: number;
  /** The box stands in front of the place in the right half, so that it stays on the chart. */
  before: boolean;
}

/** What the reader hears for one value. */
const spoken = (hit: Hit) => `${hit.title}: ${hit.rows.map((row) => (row.label ? `${row.label} ${row.value}` : row.value)).join(", ")}`;

export function ChartView({ scene, font, motion = 0, readable = true, className = "", children }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGGElement>(null);
  const mover = useRef<Mover | null>(null);
  const drawn = useRef<Scene | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const html = useMemo(() => ({ __html: svgInteractive(scene) }), [scene]);

  useBrowserLayout(() => {
    if (!layer.current || !host.current) return;
    mover.current = new Mover(layer.current, host.current);
    return () => {
      mover.current?.stop();
      drawn.current = null;
    };
  }, []);
  useBrowserLayout(() => {
    if (drawn.current === scene) return;
    if (motion > 0 && drawn.current) mover.current?.move(scene.marks, motion);
    else mover.current?.place(scene.marks);
    drawn.current = scene;
  }, [scene, motion]);

  const hit = shown ? scene.hits[shown.index] : undefined;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    if (!readable) return;
    const target = (event.target as Element).closest("[data-h]");
    const box = host.current?.getBoundingClientRect();
    if (!target || !box) return setShown(null);
    const x = event.clientX - box.left;
    setShown({ index: Number(target.getAttribute("data-h")), x, y: event.clientY - box.top, before: x > box.width / 2 });
  };

  // A finger that lifts has not left: the values stay until the next touch.
  const leave = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse") setShown(null);
  };

  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!readable || event.target !== event.currentTarget || scene.hits.length === 0 || event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (event.key === "Escape" && shown) {
      event.stopPropagation();
      setShown(null);
      return;
    }
    if (step === 0) return;
    event.preventDefault();
    const count = scene.hits.length;
    const index = shown ? (shown.index + step + count) % count : step > 0 ? 0 : count - 1;
    const mark = host.current?.querySelector(`[data-h="${index}"]`)?.getBoundingClientRect();
    const box = host.current?.getBoundingClientRect();
    if (!mark || !box) return;
    const x = mark.left + mark.width / 2 - box.left;
    setShown({ index, x, y: mark.top + Math.min(mark.height / 2, 60) - box.top, before: x > box.width / 2 });
  };

  const guide = hit?.guide;
  return (
    <div
      ref={host}
      className={`chart ${className}`}
      data-font={font}
      data-user-content=""
      {...(readable
        ? { tabIndex: 0, role: "group", "aria-label": scene.summary, onKeyDown: walk, onPointerMove: point, onPointerDown: point, onPointerLeave: leave, onBlur: () => setShown(null) }
        : {})}
    >
      <div className="chart-drawing" aria-hidden={readable || undefined} dangerouslySetInnerHTML={html} />
      <svg className="chart-over" viewBox={`0 0 ${scene.width} ${scene.height}`} aria-hidden={children ? undefined : true}>
        <g ref={layer} />
        {guide ? guide.w > 0 ? <rect x={guide.x} y={guide.y} width={guide.w} height={guide.h} className="chart-band" /> : <line x1={guide.x} x2={guide.x} y1={guide.y} y2={guide.y + guide.h} className="chart-line" /> : null}
        {children}
      </svg>
      {hit && shown ? (
        <div className="chart-tip" data-side={shown.before ? "before" : "after"} style={{ left: shown.x, top: shown.y }} aria-hidden="true">
          <strong>{hit.title}</strong>
          {hit.rows.map((row, i) => (
            <span key={i}>
              {row.color ? <i style={{ background: row.color }} /> : null}
              {row.label}
              <b>{row.value}</b>
            </span>
          ))}
        </div>
      ) : null}
      {readable ? (
        <p className="sr" aria-live="polite">
          {hit ? spoken(hit) : ""}
        </p>
      ) : null}
    </div>
  );
}
