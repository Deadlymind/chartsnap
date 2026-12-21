"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { chartName, presentData, presentSpec, rowCount } from "@/lib/chart/presentation";

import { useMemo } from "react";
import { CopyPlus, FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildScene } from "@/lib/chart/render";
import { createMeasure, serialize } from "@/lib/chart/svg";
import { CHART_TYPES, type ChartDoc } from "@/lib/chart/types";

interface SavedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  saved: ChartDoc[];
  currentId: string;
  onOpen: (doc: ChartDoc) => void;
  onDuplicate: (doc: ChartDoc) => void;
  onDelete: (doc: ChartDoc) => void;
}

function Thumbnail({ doc }: { doc: ChartDoc }) {
  const lang = useLocale();
  const html = useMemo(() => {
    const measure = createMeasure("system-ui, sans-serif");
    const { ds } = presentData(doc.data, lang);
    return { __html: serialize(buildScene(ds, presentSpec(doc.spec, ds, lang), measure).svg, { interactive: false }) };
  }, [doc, lang]);
  return <div translate="no" aria-hidden="true" className="chart-host w-36 shrink-0 overflow-hidden rounded-md ring-1 ring-foreground/10" dangerouslySetInnerHTML={html} />;
}

export function SavedDialog({ open, onOpenChange, saved, currentId, onOpen, onDuplicate, onDelete }: SavedDialogProps) {
  const lang = useLocale();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Saved charts</DialogTitle>
          <DialogDescription>Kept in this browser only. Clearing your browsing data for this site removes them.</DialogDescription>
        </DialogHeader>
        {saved.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
            <FolderOpen className="size-6" />
            No saved charts yet. Press Save (or Ctrl+S) to keep the one you are working on.
          </div>
        ) : (
          <ul className="-mx-1 max-h-[60dvh] space-y-2 overflow-y-auto px-1">
            {open &&
              saved.map((doc) => (
                <li key={doc.id} className="flex items-center gap-3 rounded-xl border p-2">
                  <Thumbnail doc={doc} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                      <span translate="no" className="max-w-full min-w-0 truncate">{chartName(doc)}</span>
                      {doc.id === currentId && <span className="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[11px] font-medium text-brand">Open now</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {CHART_TYPES.find((t) => t.id === doc.spec.type)?.label ?? "Chart"} · <span translate="no">{rowCount(Math.max(0, doc.data.cells.length - (doc.data.hasHeader ? 1 : 0)))} · {t("saved {date}", { date: new Date(doc.updatedAt).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" }) })}</span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button size="xs" onClick={() => onOpen(doc)}>
                        Open
                      </Button>
                      <Button size="xs" variant="outline" onClick={() => onDuplicate(doc)}>
                        <CopyPlus /> Duplicate
                      </Button>
                      <Button size="xs" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => onDelete(doc)} aria-label={t("Delete {name}", { name: chartName(doc) })}>
                        <Trash2 /> Delete
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
