"use client";
import { CopyPlus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { printed, useApple } from "@/kit";
import { chartName } from "@/lib/chart/presentation";
import type { ChartDoc } from "@/lib/chart/types";
import { useLocale } from "@/use-locale";
import { Dialog } from "../../ui/Dialog";
import { Picture } from "./Picture";

interface Props {
  open: boolean;
  onClose: () => void;
  charts: ChartDoc[];
  /** The chart on the desk. */
  current: string;
  onOpen: (doc: ChartDoc) => void;
  onDuplicate: (doc: ChartDoc) => void;
  /** Deletes the chart and hands back a way to undo that, or nothing when it could not be done. */
  onDelete: (doc: ChartDoc) => (() => void) | undefined;
}

/** The charts that this browser keeps. */
export function SavedDialog({ open, onClose, charts, current, onOpen, onDuplicate, onDelete }: Props) {
  const lang = useLocale();
  const apple = useApple();
  /** The last one that was deleted. It can come back as long as the editor is open, whatever has been done since. */
  const [gone, setGone] = useState<{ name: string; back: () => void } | null>(null);
  const day = useMemo(() => new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, { dateStyle: "medium" }), [lang]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Saved charts"
      intro="Kept in this browser only. Clearing your browsing data for this site removes them."
      className="wide"
    >
      <p className="gone" role="status" translate="no">
        {gone ? (
          <>
            {t('Deleted "{name}"', { name: gone.name })}
            <button
              type="button"
              className="link"
              onClick={() => {
                gone.back();
                setGone(null);
              }}
            >
              {t("Undo")}
            </button>
          </>
        ) : null}
      </p>
      {charts.length === 0 ? (
        <p className="nothing" translate="no">
          {t("No saved charts yet. Press Save, or {keys}, to keep the one you are working on.", { keys: printed("mod+s", apple).join(apple ? "" : "+") })}
        </p>
      ) : (
        <ul className="contact">
          {charts.map((doc) => {
            const name = chartName(doc);
            return (
              <li key={doc.id}>
                <button type="button" translate="no" onClick={() => onOpen(doc)}>
                  <Picture doc={doc} />
                  <strong>{name}</strong>
                  <small>{doc.id === current ? t("Open now") : t("saved {date}", { date: day.format(doc.updatedAt) })}</small>
                </button>
                <div>
                  <button type="button" className="icon" aria-label={t("Duplicate {name}", { name })} title="Duplicate" onClick={() => onDuplicate(doc)}>
                    <CopyPlus size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon"
                    aria-label={t("Delete {name}", { name })}
                    title="Delete"
                    onClick={() => {
                      const back = onDelete(doc);
                      setGone(back ? { name, back } : null);
                    }}
                  >
                    <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
