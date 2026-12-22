"use client";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { t } from "@/i18n";
import { annotationLabel } from "@/lib/chart/presentation";
import type { Annotation } from "@/lib/chart/types";
import { useWork } from "./work";

const WAYS: Partial<Record<string, [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Half percents, inside the plot. */
const half = (v: number) => Math.min(100, Math.max(0, Math.round(v * 2) / 2));

/** The free notes on the chart, to be moved with the pointer or the arrow keys. */
export function NoteGrips({ onOpen }: { onOpen: (id: string) => void }) {
  const { scene, spec, set } = useWork();
  const drag = useRef<{ id: string; x: number; y: number; from: DOMPoint; moved: boolean } | null>(null);
  const { plot } = scene;
  if (!plot) return null;

  const place = (event: PointerEvent<SVGElement>) => {
    const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : null;
  };
  const move = (id: string, x: number, y: number) => set({ annotations: spec.annotations.map((a): Annotation => (a.id === id && a.kind === "note" ? { ...a, x: half(x), y: half(y) } : a)) }, `note-${id}`);

  return scene.notes.map((box) => {
    const note = spec.annotations.find((a) => a.id === box.id);
    if (note?.kind !== "note") return null;
    const walk = (event: KeyboardEvent<SVGGElement>) => {
      const way = WAYS[event.key];
      const step = event.shiftKey ? 5 : 1;
      if (way) move(note.id, note.x + way[0] * step, note.y + way[1] * step);
      else if (event.key === "Delete" || event.key === "Backspace") set({ annotations: spec.annotations.filter((a) => a.id !== note.id) });
      else if (event.key === "Enter" || event.key === " ") onOpen(note.id);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    return (
      <g key={note.id} className="note-grip" role="button" tabIndex={0} aria-label={t("Text note: {text}", { text: annotationLabel(note) })} aria-description={t("Move it with the arrow keys. Enter opens it, Delete removes it.")} onKeyDown={walk}>
        <rect
          x={box.x - 8}
          y={box.y - 6}
          width={box.w + 16}
          height={box.h + 12}
          onPointerDown={(event) => {
            const from = place(event);
            if (event.button !== 0 || !from) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { id: note.id, x: note.x, y: note.y, from, moved: false };
          }}
          onPointerMove={(event) => {
            const at = place(event);
            const held = drag.current;
            if (held?.id !== note.id || !at) return;
            const [dx, dy] = [at.x - held.from.x, at.y - held.from.y];
            if (!held.moved && Math.hypot(dx, dy) < 4) return;
            held.moved = true;
            move(note.id, held.x + (dx / plot.w) * 100, held.y + (dy / plot.h) * 100);
          }}
          onPointerUp={() => {
            if (drag.current?.id === note.id && !drag.current.moved) onOpen(note.id);
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        />
      </g>
    );
  });
}
