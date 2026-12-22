"use client";
import { useRef, type KeyboardEvent } from "react";
import { ChartPanel } from "./panels/Chart";
import { HeadlinePanel } from "./panels/Headline";
import { LookPanel } from "./panels/Look";
import { NotesPanel } from "./panels/Notes";

export type Panel = "headline" | "chart" | "look" | "notes";

export const PANELS: { id: Panel; label: string }[] = [
  { id: "headline", label: "Headline" },
  { id: "chart", label: "Chart" },
  { id: "look", label: "Look" },
  { id: "notes", label: "Notes" },
];

/** The settings of the chart, one subject at a time. */
export function Inspector({ panel, onPanel, note }: { panel: Panel; onPanel: (panel: Panel) => void; note: { id: string } | null }) {
  const tabs = useRef<HTMLDivElement>(null);
  const walk = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = PANELS.length;
    const at = PANELS.findIndex((one) => one.id === panel);
    const forward = document.documentElement.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const next = { [forward]: at + 1, [forward === "ArrowRight" ? "ArrowLeft" : "ArrowRight"]: at - 1 + count, Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = PANELS[next % count].id;
    onPanel(target);
    tabs.current?.querySelector<HTMLElement>(`#tab-${target}`)?.focus();
  };
  return (
    <section className="inspector" aria-label="Settings">
      <div className="tabs" role="tablist" aria-label="Settings" ref={tabs} onKeyDown={walk}>
        {PANELS.map(({ id, label }) => (
          <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={panel === id} aria-controls="panel" tabIndex={panel === id ? 0 : -1} onClick={() => onPanel(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="panel" id="panel" role="tabpanel" aria-labelledby={`tab-${panel}`} key={panel}>
        {panel === "headline" ? <HeadlinePanel /> : panel === "chart" ? <ChartPanel /> : panel === "look" ? <LookPanel /> : <NotesPanel open={note} />}
      </div>
    </section>
  );
}
