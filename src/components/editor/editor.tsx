"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { chartName, duplicateDoc, editSpec, namedDoc, presentData, presentSpec, rowCount } from "@/lib/chart/presentation";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ClipboardCopy,
  CodeXml,
  CopyPlus,
  Database,
  Download,
  FilePlus2,
  FlaskConical,
  FolderOpen,
  ImageDown,
  Save,
  Table2,
  ChartColumn,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { downloadBlob, downloadText, embedPage, embedSnippet, maxPngScale, pngBlob, slugify, svgFile } from "@/lib/chart/export";
import { buildDataset, datasetToCsv, detectHeader, importGrid, suggestMapping, transposeCells } from "@/lib/chart/parse";
import { FONTS, buildScene } from "@/lib/chart/render";
import { SAMPLES, findSample, sampleDoc } from "@/lib/chart/samples";
import { loadCurrent, loadSaved, storeCurrent, storeSaved } from "@/lib/chart/storage";
import { createMeasure } from "@/lib/chart/svg";
import { defaultSpec, uid, type ChartDoc, type ChartSpec, type DataState, type Dataset } from "@/lib/chart/types";
import { AnnotationsPanel } from "./annotations-panel";
import { ChartPanel } from "./chart-panel";
import { Segments } from "./controls";
import { DataPanel } from "./data-panel";
import { ChartPreview, DataTable, Warnings } from "./preview";
import { SavedDialog } from "./saved-dialog";
import { StylePanel } from "./style-panel";

function blankDoc(): ChartDoc {
  return {
    id: uid(),
    name: "Untitled chart",
    seededName: true,
    updatedAt: Date.now(),
    data: { seeded: [[true, true]], cells: [["Category", "Value"], ["", ""], ["", ""], ["", ""], ["", ""]], hasHeader: true, numberStyle: "auto", types: {}, sort: null, filters: [] },
    spec: { ...defaultSpec(), x: 0, series: [1] },
  };
}

function initialDoc(sampleId: string | null): { doc: ChartDoc; restored: boolean } {
  const sample = findSample(sampleId);
  if (sample) return { doc: sampleDoc(sample), restored: false };
  const current = loadCurrent();
  return current ? { doc: current, restored: true } : { doc: sampleDoc(SAMPLES[0]), restored: false };
}

/** If none of the chosen series is a number column any more, fall back to a sensible pick. */
function healSpec(spec: ChartSpec, ds: Dataset): ChartSpec {
  const numeric = ds.columns.filter((c) => c.type === "number");
  const xOk = spec.x === null || !!ds.columns[spec.x];
  const valid = spec.series.filter((i) => ds.columns[i]?.type === "number" && i !== spec.x);
  if (xOk && (valid.length > 0 || numeric.length === 0)) return valid.length === spec.series.length ? spec : { ...spec, series: valid };
  const guess = suggestMapping(ds);
  const x = xOk ? spec.x : guess.x;
  const series = valid.length > 0 ? valid : numeric.map((c) => c.index).filter((i) => i !== x).slice(0, 8);
  return { ...spec, x, series };
}

/** Removes a column and renumbers everything that pointed at a later one. */
function dropColumn(doc: ChartDoc, col: number): ChartDoc {
  const shift = (i: number) => (i > col ? i - 1 : i);
  const remap = <T,>(record: Record<number, T>) => {
    const out: Record<number, T> = {};
    for (const [key, value] of Object.entries(record)) if (Number(key) !== col) out[shift(Number(key))] = value;
    return out;
  };
  const { data, spec } = doc;
  return {
    ...doc,
    data: {
      ...data,
      seeded: data.seeded?.map((r) => r.filter((_, i) => i !== col)),
      cells: data.cells.map((r) => r.filter((_, i) => i !== col)),
      types: remap(data.types),
      sort: data.sort && data.sort.col !== col ? { ...data.sort, col: shift(data.sort.col) } : null,
      filters: data.filters.filter((f) => f.col !== col).map((f) => ({ ...f, col: shift(f.col) })),
    },
    spec: {
      ...spec,
      x: spec.x === null || spec.x === col ? null : shift(spec.x),
      series: spec.series.filter((i) => i !== col).map(shift),
      lineSeries: spec.lineSeries.filter((i) => i !== col).map(shift),
      size: spec.size === null || spec.size === col ? null : shift(spec.size),
      label: spec.label === null || spec.label === col ? null : shift(spec.label),
      colors: remap(spec.colors),
      annotations: spec.annotations.filter((a) => a.kind !== "point" || a.series !== col).map((a) => (a.kind === "point" ? { ...a, series: shift(a.series) } : a)),
    },
  };
}

export function Editor({ sample }: { sample: string | null }) {
  const [initial] = useState(() => initialDoc(sample));
  const [doc, setDocState] = useState<ChartDoc>(initial.doc);
  const [saved, setSaved] = useState<ChartDoc[]>(() => loadSaved());
  // "Saved" only while the working copy is identical to the saved chart with the same id.
  const [changed, setChanged] = useState(() => {
    const match = loadSaved().find((d) => d.id === initial.doc.id);
    return !match || JSON.stringify(match) !== JSON.stringify(initial.doc);
  });
  const [tab, setTab] = useState("data");
  const [view, setView] = useState<"chart" | "table">("chart");
  const [savedOpen, setSavedOpen] = useState(false);
  const [embedOpen, setEmbedOpen] = useState(false);

  const edit = useCallback((update: (d: ChartDoc) => ChartDoc) => {
    setDocState(update);
    setChanged(true);
  }, []);

  const lang = useLocale();
  const { data, ds } = useMemo(() => presentData(doc.data, lang), [doc.data, lang]);
  const rawSpec = useMemo(() => healSpec(doc.spec, ds), [doc.spec, ds]);
  const spec = useMemo(() => presentSpec(rawSpec, ds, lang), [rawSpec, ds, lang]);
  const name = chartName(doc);
  const measure = useMemo(() => createMeasure((FONTS[spec.font] ?? FONTS.system).stack), [spec.font]);
  const scene = useMemo(() => buildScene(ds, spec, measure), [ds, spec, measure]);

  // Keep the work in progress, so a reload or a closed tab loses nothing.
  useEffect(() => {
    const timer = setTimeout(() => storeCurrent(doc), 400);
    return () => clearTimeout(timer);
  }, [doc]);

  // A sample link is a one-off: once it is open, drop ?sample= so that a reload restores the work in progress instead of a fresh sample.
  useEffect(() => {
    if (sample && storeCurrent(initial.doc)) {
      const url = new URL(window.location.href);
      url.searchParams.delete("sample");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [sample, initial.doc]);

  const onSpec = useCallback((patch: Partial<ChartSpec>) => edit((d) => ({ ...d, spec: editSpec(healSpec(d.spec, buildDataset(d.data)), patch) })), [edit]);
  const onData = useCallback((update: (d: DataState) => DataState) => edit((d) => ({ ...d, data: update(d.data) })), [edit]);

  const replaceData = useCallback(
    (rows: string[][], name?: string) =>
      edit((d) => {
        const data = importGrid(rows);
        const parsed = buildDataset(data);
        const mapping = suggestMapping(parsed);
        // Charts made from 1.234,5 data print their numbers the same way.
        const separators = parsed.decimal === "comma" ? "1.234,5" : d.spec.number.separators === "1.234,5" ? "1,234.5" : d.spec.number.separators;
        const stale = !!d.spec.seeded?.title;
        return {
          ...d,
          name: name ?? (stale ? "Untitled chart" : d.name),
          seededName: name === undefined && (stale || d.seededName),
          copies: name !== undefined || stale ? undefined : d.copies,
          data,
          spec: {
            ...d.spec,
            ...mapping,
            ...(stale ? { title: "", subtitle: "", source: "", seeded: undefined, palette: "snap" } : {}),
            number: { ...(stale ? defaultSpec().number : d.spec.number), separators },
            colors: {},
            annotations: [],
            sort: "none",
            stack: "none",
            xTitle: "",
            yTitle: "",
            y2Title: "",
          },
        };
      }),
    [edit],
  );

  const transpose = () =>
    edit((d) => {
      const cells = transposeCells(d.data.cells);
      const data: DataState = { cells, seeded: d.data.seeded && transposeCells(d.data.seeded, false), hasHeader: detectHeader(cells) || d.data.hasHeader, numberStyle: d.data.numberStyle, types: {}, sort: null, filters: [] };
      return { ...d, data, spec: { ...d.spec, ...suggestMapping(buildDataset(data)), type: d.spec.type, colors: {}, annotations: [] } };
    });

  const open = (next: ChartDoc, isSaved: boolean) => {
    setDocState(next);
    setChanged(!isSaved);
    setTab("data");
    setView("chart");
  };

  const save = useCallback(() => {
    const stamped = { ...namedDoc(doc), updatedAt: Date.now() };
    // Start from what is in storage now: another tab may have saved a chart since this one loaded.
    const list = [stamped, ...loadSaved().filter((d) => d.id !== stamped.id)];
    if (!storeSaved(list)) return toast.error("Could not save. Your browser's storage for this site is full or switched off.");
    setSaved(list);
    setDocState(stamped);
    setChanged(false);
    toast.success("Chart saved in this browser", { description: "Open it again from Saved charts." });
  }, [doc]);

  const duplicate = () => {
    const copy: ChartDoc = duplicateDoc(doc);
    const list = [copy, ...loadSaved()];
    if (!storeSaved(list)) return toast.error("Could not save the copy. Your browser's storage for this site is full or switched off.");
    setSaved(list);
    open(copy, true);
    toast.success("Duplicate created", { description: <span translate="no">{t('You are now editing "{name}".', { name: chartName(copy) })}</span> });
  };

  const updateSaved = (list: ChartDoc[]) => {
    if (!storeSaved(list)) return toast.error("Could not update saved charts.");
    setSaved(list);
    if (!list.some((d) => d.id === doc.id)) setChanged(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  /* ---------------------------------------------------------------- export */

  const fileBase = slugify(name.trim() && name !== t("Untitled chart") ? name : spec.title || name);
  const topScale = maxPngScale(scene);

  const exportSvg = () => {
    downloadText(svgFile(scene), `${fileBase}.svg`, "image/svg+xml");
    toast.success("SVG downloaded", { description: t("{size}. Text stays editable text.", { size: `${scene.width} × ${scene.height}` }) });
  };
  const exportPng = async (scale: number) => {
    try {
      const blob = await pngBlob(scene, scale);
      downloadBlob(blob, `${fileBase}${scale > 1 ? `@${scale}x` : ""}.png`);
      toast.success("PNG downloaded", { description: t("{size} pixels", { size: `${scene.width * scale} × ${scene.height * scale}` }) });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The PNG could not be created.");
    }
  };
  const copyImage = async () => {
    try {
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("unsupported");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob(scene, Math.min(2, topScale)) })]);
      toast.success("Image copied", { description: "Paste it into a document, slide or chat." });
    } catch {
      toast.error("The image could not be copied", { description: "Your browser blocked clipboard access. Download the PNG instead." });
    }
  };
  const copyText = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(done);
    } catch {
      toast.error("Copying was blocked by the browser. Select the text and copy it by hand.");
    }
  };
  const exportCsv = () => {
    downloadText(datasetToCsv(ds), `${fileBase}.csv`, "text/csv");
    toast.success("CSV downloaded", { description: t("{rows} with numbers and dates cleaned up", { rows: rowCount(ds.rowCount) }) });
  };

  const snippet = useMemo(() => (embedOpen ? embedSnippet(scene) : ""), [embedOpen, scene]);
  const firstSeries = ds.columns[spec.series[0]];
  const ratio = scene.width / scene.height;

  return (
    <div className="mx-auto flex w-full max-w-[1800px] flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 sm:px-6">
        <Input
          dir="auto"
          aria-label="Chart name"
          value={name}
          onChange={(e) => {
            const value = e.target.value;
            edit((d) => ({ ...d, name: value, seededName: false, copies: undefined }));
          }}
          className="h-8 w-full max-w-64 border-transparent bg-transparent px-2 font-medium shadow-none hover:border-input focus-visible:border-ring sm:w-64"
        />
        <span className="hidden text-xs text-muted-foreground sm:inline" role="status">
          {changed ? "Not saved yet" : "Saved in this browser"}
        </span>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                <FlaskConical /> Samples <ChevronDown className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel>Sample data (fictional figures)</DropdownMenuLabel>
              {SAMPLES.map((s) => (
                <DropdownMenuItem key={s.id} onSelect={() => open(sampleDoc(s), false)} className="flex-col items-start gap-0">
                  <span translate="no" className="font-medium">{t(s.name)}</span>
                  <span translate="no" className="text-xs text-muted-foreground">{t(s.blurb)}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="sm" onClick={() => open(blankDoc(), false)}>
            <FilePlus2 /> New
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSavedOpen(true)}>
            <FolderOpen /> Saved charts{saved.length > 0 ? ` (${saved.length})` : ""}
          </Button>
          <Button variant="ghost" size="sm" onClick={duplicate}>
            <CopyPlus /> Duplicate
          </Button>
          <Button variant="outline" size="sm" onClick={save}>
            <Save /> Save
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="bg-brand text-brand-foreground hover:bg-brand/90">
                <Download /> Export <ChevronDown className="opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>Image</DropdownMenuLabel>
              <DropdownMenuItem onSelect={exportSvg}>
                <Download /> SVG (vector, editable text)
              </DropdownMenuItem>
              {[1, 2, 3, 4].filter((s) => s <= topScale).map((s) => (
                <DropdownMenuItem key={s} onSelect={() => void exportPng(s)}>
                  <ImageDown /> PNG {s}x
                  <span dir="ltr" className="ms-auto text-xs text-muted-foreground tabular">
                    {scene.width * s} × {scene.height * s}
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onSelect={() => void copyImage()}>
                <ClipboardCopy /> Copy image to clipboard
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Code and data</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setEmbedOpen(true)}>
                <CodeXml /> Embed code (HTML)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void copyText(svgFile(scene), "SVG code copied")}>
                <ClipboardCopy /> Copy SVG code
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={exportCsv}>
                <Database /> Cleaned data (CSV)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(22rem,27rem)_minmax(0,1fr)]">
        <aside className="order-2 border-t lg:order-1 lg:h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:border-t-0 lg:border-r" aria-label="Chart settings">
          <Tabs value={tab} onValueChange={setTab} className="gap-0">
            <div className="sticky top-0 z-30 border-b bg-background px-4 py-2">
              <TabsList className="grid h-auto w-full grid-cols-4 [&_button]:h-auto [&_button]:whitespace-normal [&_button]:[overflow-wrap:anywhere]">
                <TabsTrigger value="data">Data</TabsTrigger>
                <TabsTrigger value="chart">Chart</TabsTrigger>
                <TabsTrigger value="style">Style</TabsTrigger>
                <TabsTrigger value="annotate">Annotate</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="data">
              <DataPanel
                data={data}
                ds={ds}
                onData={onData}
                onReplace={replaceData}
                onDropColumn={(col) => edit((d) => dropColumn(d, col))}
                onTranspose={transpose}
                onClear={() => edit((d) => ({ ...d, data: blankDoc().data, spec: { ...d.spec, x: 0, series: [1], colors: {}, annotations: [] } }))}
              />
            </TabsContent>
            <TabsContent value="chart">
              <ChartPanel spec={spec} ds={ds} onSpec={onSpec} />
            </TabsContent>
            <TabsContent value="style">
              <StylePanel spec={spec} onSpec={onSpec} detectedUnit={{ prefix: firstSeries?.prefix ?? "", suffix: firstSeries?.suffix ?? "" }} />
            </TabsContent>
            <TabsContent value="annotate">
              <AnnotationsPanel spec={rawSpec} ds={ds} onSpec={onSpec} />
            </TabsContent>
          </Tabs>
        </aside>

        <section className="order-1 space-y-3 bg-muted/40 p-4 sm:p-6 lg:order-2 lg:h-[calc(100dvh-6.5rem)] lg:overflow-y-auto" aria-label="Preview">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="w-64 max-w-full">
              <Segments
                label="Preview"
                value={view}
                options={[
                  { value: "chart", label: "Chart" },
                  { value: "table", label: "Data table" },
                ]}
                onChange={setView}
              />
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground tabular">
              {view === "chart" ? <ChartColumn className="size-3.5" /> : <Table2 className="size-3.5" />}
              <span translate="no">{t("{width} × {height} px · exports exactly as shown", { width: scene.width, height: scene.height })}</span>
            </p>
          </div>
          {view === "chart" ? (
            <div className="mx-auto w-full" style={{ maxWidth: `min(100%, ${scene.width}px, calc((100dvh - 13.5rem) * ${ratio.toFixed(4)}))` }}>
              <ChartPreview scene={scene} transparent={spec.transparent} />
            </div>
          ) : (
            <DataTable scene={scene} />
          )}
          <Warnings items={scene.warnings} />
        </section>
      </div>

      <SavedDialog
        open={savedOpen}
        onOpenChange={setSavedOpen}
        saved={saved}
        currentId={doc.id}
        onOpen={(d) => {
          open(d, true);
          setSavedOpen(false);
        }}
        onDuplicate={(d) => updateSaved([duplicateDoc(d), ...loadSaved()])}
        onDelete={(d) => {
          updateSaved(loadSaved().filter((x) => x.id !== d.id));
          toast(<span translate="no">{t('Deleted "{name}"', { name: chartName(d) })}</span>, { action: { label: "Undo", onClick: () => updateSaved([d, ...loadSaved().filter((x) => x.id !== d.id)]) } });
        }}
      />

      <Dialog open={embedOpen} onOpenChange={setEmbedOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Embed this chart</DialogTitle>
            <DialogDescription>
              Paste this into any web page. It is self-contained: the chart is inline SVG with a small script for hover tooltips, and it loads nothing from ChartSnap or anywhere else.
            </DialogDescription>
          </DialogHeader>
          <Textarea dir="ltr" readOnly value={snippet} aria-label="Embed code" spellCheck={false} className="h-56 font-mono text-[11px] break-all" onFocus={(e) => e.currentTarget.select()} />
          <p className="text-xs text-muted-foreground tabular">{t("{size} KB · scales to the width of its container, up to {width}px", { size: (new Blob([snippet]).size / 1024).toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), width: scene.width })}</p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                downloadText(embedPage(scene, spec.title || name), `${fileBase}.html`, "text/html");
                toast.success("HTML file downloaded");
              }}
            >
              <Download /> Download .html
            </Button>
            <Button className="bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => void copyText(snippet, "Embed code copied")}>
              <ClipboardCopy /> Copy code
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
