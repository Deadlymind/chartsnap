"use client";
import { StickyNote } from "lucide-react";
import { useId } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { notesOf, type Finding } from "@/lib/chart/findings";
import type { Story } from "@/lib/chart/types";
import { Check, Group, Text } from "../../ui/fields";
import { useWork } from "../work";

const SILENT: Story = { id: "auto", title: false, color: false, mark: false };

/** What the chart says: its headline, and everything else the numbers would have to say. */
export function HeadlinePanel() {
  const { spec, told, found, story, scene, set } = useWork();
  const id = useId();
  const own = spec.story ?? SILENT;
  const writes = own.title && !!story;

  /** Tells another story, or stops telling one when nothing of it is left. */
  const tell = (patch: Partial<Story>, title?: string) => {
    const next = { ...own, ...patch };
    set({ story: next.title || next.color || next.mark ? next : null, ...(title === undefined ? {} : { title }) });
  };
  const keep = (finding: Finding) => {
    set({ annotations: [...spec.annotations, ...notesOf(finding)] });
    toast.success(t("Added as a note"), { description: finding.title });
  };

  return (
    <>
      <div className="group">
        <div className="field headline-text" data-wide="">
          <label htmlFor={id}>Headline</label>
          <textarea
            id={id}
            className="area"
            rows={3}
            dir="auto"
            placeholder="Say what the chart shows"
            value={told.title}
            onChange={(event) => set({ title: event.currentTarget.value, story: own.color || own.mark ? { ...own, title: false } : null }, "title")}
          />
        </div>
        <Check
          label="Rewrite it when the numbers change"
          hint={writes ? undefined : story ? "Off: these are your own words." : undefined}
          checked={writes}
          disabled={!story}
          onChange={(on) => (on ? tell({ title: true, color: true, mark: true }) : tell({ title: false }, told.title))}
        />
      </div>

      <Group title="What the numbers say">
        {found.length === 0 ? (
          <p className="hint">Nothing stands out yet. Plot at least three rows of numbers, and the desk will find the news in them.</p>
        ) : (
          <ul className="findings" data-wide="">
            {found.map((finding, i) => (
              <li key={finding.id} data-on={(spec.story && finding === story) || undefined}>
                <button type="button" translate="no" aria-pressed={own.title && finding === story} onClick={() => tell({ id: i === 0 ? "auto" : finding.id, title: true, color: true, mark: true })}>
                  <strong>{finding.title}</strong>
                  <small>{finding.proof}</small>
                </button>
                <button type="button" className="icon" aria-label={t("Add as a note: {finding}", { finding: finding.title })} title="Add as a note" onClick={() => keep(finding)}>
                  <StickyNote size={18} strokeWidth={2} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Check label="Colour what the headline is about" checked={own.color && !!story} disabled={!story} onChange={(color) => tell({ color })} />
        <Check label="Draw the evidence" hint="Averages, first and last values, the point it is about." checked={own.mark && !!story} disabled={!story} onChange={(mark) => tell({ mark })} />
      </Group>

      <Group title="Small print">
        <Text wide label="Subtitle" value={told.subtitle} placeholder="What is measured, and in which unit" onChange={(subtitle) => set({ subtitle }, "subtitle")} />
        <Text wide label="Source note" value={told.source} placeholder="Where the numbers come from" onChange={(source) => set({ source }, "source")} />
        <Text wide rows={3} label="Description for screen readers" value={spec.alt} placeholder={scene.summary} hint="Empty: the description is written from the data." onChange={(alt) => set({ alt }, "alt")} />
      </Group>
    </>
  );
}
