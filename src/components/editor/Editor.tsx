"use client";
import { ChartNoAxesColumn, Heading, Palette, SlidersHorizontal, StickyNote, Table2, type LucideIcon } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { t } from "@/i18n";
import { toast, useCommands, useDraft, useHistory, useIntake } from "@/kit";
import { AUTO_STORY, blankDoc, datasetOf, healSpec, replaceData } from "@/lib/chart/document";
import { draw, readSpec } from "@/lib/chart/draw";
import { asKind, isKind } from "@/lib/chart/examples";
import { ACCEPT, type LoadedSheet } from "@/lib/chart/files";
import { pickStory } from "@/lib/chart/findings";
import { MAX_ROWS, parseDelimited, trimGrid } from "@/lib/chart/parse";
import { chartName, duplicateDoc, editSpec, leftOut, namedDoc, presentData, rowCount } from "@/lib/chart/presentation";
import { readInBackground } from "@/lib/chart/reader";
import { SAMPLES, findSample, sampleDoc } from "@/lib/chart/samples";
import { loadSaved, normalizeDoc, savedCharts, storeSaved, takeHandover, takeOldDraft } from "@/lib/chart/storage";
import { uid, type ChartDoc, type ChartSpec } from "@/lib/chart/types";
import { DRAFT } from "@/lib/site";
import { useLocale } from "@/use-locale";
import { useMeasure } from "../chart/measure";
import { DataSheet } from "./DataSheet";
import { EmbedDialog } from "./dialogs/Embed";
import { PasteDialog } from "./dialogs/Paste";
import { SamplesDialog } from "./dialogs/Samples";
import { SavedDialog } from "./dialogs/Saved";
import { Inspector, type Panel } from "./Inspector";
import { KindRail } from "./KindRail";
import { Stage } from "./Stage";
import { useExports } from "./useExports";
import { WorkBar, type Actions } from "./WorkBar";
import { WorkContext, type Work } from "./work";
import "./editor.css";

/** What lies on the desk on a first visit. */
const START = sampleDoc(SAMPLES[0]);
/** Charts that nobody has worked on: samples and empty tables as they came. They are not worth a draft. */
const untouched = new WeakSet<ChartDoc>([START]);
/** Charts that lie among the saved ones exactly as they are. */
const stored = new WeakSet<ChartDoc>();
const NOTHING: ChartDoc[] = [];

/** On a phone one part of the desk is open at a time. */
type Part = Panel | "kind" | "data";
const PARTS: { id: Part; label: string; icon: LucideIcon }[] = [
  { id: "headline", label: "Headline", icon: Heading },
  { id: "kind", label: "Kind", icon: ChartNoAxesColumn },
  { id: "data", label: "Data", icon: Table2 },
  { id: "chart", label: "Chart", icon: SlidersHorizontal },
  { id: "look", label: "Look", icon: Palette },
  { id: "notes", label: "Notes", icon: StickyNote },
];

type Sheet = "samples" | "saved" | "paste" | "embed" | null;

export function Editor() {
  const lang = useLocale();
  const { value: doc, set: commit, undo, redo, canUndo, canRedo, reset } = useHistory<ChartDoc>(START);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [panel, setPanel] = useState<Panel>("headline");
  const [part, setPart] = useState<Part>("headline");
  /** Without a height of its own the table takes a share of the window. */
  const [table, setTable] = useState<{ open: boolean; height?: number }>({ open: true });
  const [writing, setWriting] = useState(false);
  const [lit, setLit] = useState<{ row: number } | null>(null);
  const [note, setNote] = useState<{ id: string } | null>(null);
  const [book, setBook] = useState<{ doc: string; name: string; sheets: LoadedSheet[]; at: number } | null>(null);
  const saved = useSyncExternalStore(savedCharts.watch, savedCharts.get, () => NOTHING);

  /* From the table to the picture. The picture may lag behind fast typing; the table never does. */
  const { data, ds } = useMemo(() => presentData(doc.data, lang), [doc.data, lang]);
  const spec = useMemo(() => healSpec(doc.spec, ds), [doc.spec, ds]);
  const late = useDeferredValue(useMemo(() => ({ ds, spec }), [ds, spec]));
  const measure = useMeasure(spec.font);
  const reading = useMemo(() => readSpec(late.ds, late.spec, lang), [late, lang]);
  const scene = useMemo(() => draw(reading, measure), [reading, measure]);

  const edit = commit;
  const set = useCallback(
    (patch: Partial<ChartSpec>, label?: string) => commit((now) => ({ ...now, spec: editSpec(healSpec(now.spec, datasetOf(now.data)), patch) }), label),
    [commit],
  );
  const work = useMemo<Work>(() => {
    const { found, spec: told } = reading;
    const story = spec.story ? pickStory(found, spec.story.id) : (found[0] ?? null);
    const focus = spec.story?.color ? (story?.focus ?? null) : spec.focus;
    return { doc, data, ds, spec, told, found, story, lit: focus, scene, edit, set };
  }, [doc, data, ds, spec, reading, scene, edit, set]);

  // A chart without a name of its own is saved under its headline.
  const title = (doc.seededName && doc.name === "Untitled chart" && reading.spec.title.trim()) || chartName(doc);
  const out = useExports(scene, reading.ds, spec.font, title);

  /* ---------------------------------------------------------------- opening and keeping */

  const open = (next: ChartDoc) => {
    commit(next);
    setWriting(false);
    setLit(null);
    setNote(null);
    setSheet(null);
  };
  const fresh = (next: ChartDoc) => {
    untouched.add(next);
    open(next);
  };
  const newChart = () => {
    fresh(blankDoc());
    setTable((now) => ({ ...now, open: true }));
  };
  const takeRows = (rows: string[][], name?: string) => open({ ...replaceData(doc, rows, name), id: uid() });

  const openFile = async (file: File) => {
    try {
      const sheets = await readInBackground(file);
      const name = file.name.replace(/\.[^.]+$/, "");
      const next = { ...replaceData(doc, sheets[0].rows, name), id: uid() };
      open(next);
      setBook(sheets.length > 1 ? { doc: next.id, name, sheets, at: 0 } : null);
      toast.success(t("Opened {file}", { file: file.name }), { description: [rowCount(sheets[0].rows.length - (next.data.hasHeader ? 1 : 0)), sheets.length > 1 ? t("{count} worksheets", { count: sheets.length }) : "", leftOut(sheets[0]) ?? ""].filter(Boolean).join(". ") });
    } catch (error) {
      toast.error(t("{file} could not be opened", { file: file.name }), { description: t(error instanceof Error ? error.message : "That file could not be read.") });
    }
  };
  const { pick, field } = useIntake({ accept: ACCEPT, dropText: t("Drop it here to chart it"), onFiles: ([file]) => void openFile(file) });
  const turnTo = (at: number) => {
    if (!book) return;
    setBook({ ...book, at });
    commit((now) => replaceData(now, book.sheets[at].rows, book.name));
  };

  const store = (list: ChartDoc[]) => {
    if (storeSaved(list)) return true;
    toast.error("Could not save. Your browser's storage for this site is full or switched off.");
    return false;
  };
  const keep = () => {
    const kept: ChartDoc = { ...namedDoc(doc), updatedAt: Date.now() };
    if (!store([kept, ...loadSaved().filter((one) => one.id !== kept.id)])) return;
    stored.add(doc);
    toast.success("Chart saved in this browser", { id: "kept", description: t("Open it again from Saved charts.") });
  };
  const duplicate = (from: ChartDoc) => {
    const copy = duplicateDoc(from);
    if (!store([copy, ...loadSaved()])) return;
    stored.add(copy);
    open(copy);
    toast.success("Duplicate created", { description: t('You are now editing "{name}".', { name: chartName(copy) }) });
  };
  const remove = (gone: ChartDoc) => {
    const before = loadSaved();
    return store(before.filter((one) => one.id !== gone.id)) ? () => void store(before) : undefined;
  };
  const safe = stored.has(doc) && saved.some((one) => one.id === doc.id);

  /* ---------------------------------------------------------------- the first moment */

  /** A chart was brought along on purpose. A draft from last time must not push it aside. */
  const brought = useRef(false);
  useEffect(() => {
    const address = new URL(window.location.href);
    const sample = findSample(address.searchParams.get("sample"));
    const kind = address.searchParams.get("kind");
    if (address.searchParams.has("sample")) {
      address.searchParams.delete("sample");
      address.searchParams.delete("kind");
      window.history.replaceState(window.history.state, "", address);
    }
    const first = sample ? (isKind(kind) ? asKind(sampleDoc(sample), kind) : sampleDoc(sample)) : (takeHandover() ?? takeOldDraft());
    if (!first) return;
    if (sample) untouched.add(first);
    brought.current = true;
    reset(first);
  }, [reset]);
  const draft = useDraft<ChartDoc>(DRAFT, untouched.has(doc) ? null : doc, (value) => {
    const found = normalizeDoc(value);
    if (!found) return;
    if (!brought.current && untouched.has(doc) && !canUndo) {
      reset(found);
      return;
    }
    // Until something is changed, the draft of last time stays where it is.
    untouched.add(doc);
    toast("Your last chart is still here.", { id: "last", duration: 14_000, action: { label: "Open it", onClick: () => open(found) } });
  });

  /* ---------------------------------------------------------------- the clipboard */

  const pasteText = useRef<(text: string) => boolean>(() => false);
  useEffect(() => {
    pasteText.current = (text) => {
      if (sheet || !/[\t\n\r]/.test(text.trim())) return false;
      const table = trimGrid(parseDelimited(text, undefined, false));
      if (table.rows.length < 2) return false;
      takeRows(table.rows);
      toast.success(t("Pasted {rows}", { rows: rowCount(table.rows.length) }), { description: leftOut(table) });
      return true;
    };
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.("input, textarea, select, dialog, [contenteditable]")) return;
      if (pasteText.current(event.clipboardData?.getData("text/plain") ?? "")) event.preventDefault();
    };
    // Before the shared handler for files, because copied cells carry a picture of themselves.
    window.addEventListener("paste", paste, true);
    return () => window.removeEventListener("paste", paste, true);
  }, []);

  /* ---------------------------------------------------------------- what can be done from anywhere */

  const show = (next: Part) => {
    setPart(next);
    if (next !== "kind" && next !== "data") setPanel(next);
  };
  const write = () => {
    if (scene.title) setWriting(true);
    else show("headline");
  };
  const actions: Actions = {
    undo,
    redo,
    canUndo,
    canRedo,
    fresh: newChart,
    pickFile: pick,
    paste: () => setSheet("paste"),
    samples: () => setSheet("samples"),
    saved: () => setSheet("saved"),
    keep,
    duplicate: () => duplicate(doc),
    embed: () => setSheet("embed"),
  };
  const chart = t("Chart");
  useCommands([
    { id: "undo", title: t("Undo"), group: chart, keys: "mod+z", run: undo, when: canUndo },
    { id: "redo", title: t("Redo"), group: chart, keys: ["mod+shift+z", "mod+y"], run: redo, when: canRedo },
    { id: "save", title: t("Save this chart in the browser"), group: chart, keys: "mod+s", run: keep },
    { id: "open", title: t("Open file"), group: chart, keys: "mod+o", run: pick, also: "csv excel xlsx" },
    { id: "png", title: t("Download PNG"), group: chart, keys: "mod+e", run: () => void out.png(out.usual), also: "export image" },
    { id: "svg", title: t("Download SVG"), group: chart, run: () => void out.svg(), also: "export vector" },
    { id: "headline", title: t("Write the headline"), group: chart, keys: "h", run: write },
    { id: "strongest", title: t("Let the numbers write the headline"), group: chart, run: () => set({ story: AUTO_STORY }), when: reading.found.length > 0 },
    { id: "table", title: table.open ? t("Hide the table") : t("Show the table"), group: chart, keys: "d", run: () => setTable((now) => ({ ...now, open: !now.open })) },
    { id: "new", title: t("New chart"), group: chart, run: newChart },
    { id: "paste", title: t("Paste data"), group: chart, run: actions.paste },
    { id: "samples", title: t("Samples"), group: chart, run: actions.samples },
    { id: "saved", title: t("Saved charts"), group: chart, run: actions.saved },
    { id: "embed", title: t("Embed code (HTML)"), group: chart, run: actions.embed },
  ]);

  return (
    <WorkContext value={work}>
      <main id="main" className="workspace" data-part={part} data-table={table.open ? "open" : "closed"} style={table.height ? ({ "--table": `${table.height}px` } as CSSProperties) : undefined}>
        <h1 className="sr">ChartSnap chart maker</h1>
        <WorkBar actions={actions} out={out} state={safe ? "Saved in this browser" : draft.refused ? "This browser keeps no unfinished charts" : "Not saved yet"} savedCount={saved.length} />
        <KindRail />
        <Stage
          writing={writing}
          onWriting={setWriting}
          onRow={(row) => setLit({ row })}
          onNote={(id) => {
            show("notes");
            setNote({ id });
          }}
          onPaste={actions.paste}
          onFile={pick}
          onSamples={actions.samples}
        />
        <DataSheet
          open={table.open}
          onOpen={(isOpen) => setTable((now) => ({ ...now, open: isOpen }))}
          onHeight={(height) => setTable((now) => ({ ...now, height }))}
          onFile={pick}
          onPaste={actions.paste}
          book={book?.doc === doc.id ? { names: book.sheets.map((one) => one.name), at: book.at } : null}
          onWorksheet={turnTo}
          lit={lit}
        />
        <Inspector panel={panel} onPanel={show} note={note} />
        <nav className="dock" aria-label="Parts of the desk">
          {PARTS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={part === id} onClick={() => show(id)}>
              <Icon size={20} strokeWidth={2} aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>
      </main>
      <SamplesDialog open={sheet === "samples"} onClose={() => setSheet(null)} onOpen={(sample) => fresh(sampleDoc(sample))} />
      <SavedDialog
        open={sheet === "saved"}
        onClose={() => setSheet(null)}
        charts={saved}
        current={doc.id}
        onOpen={(one) => {
          stored.add(one);
          open(one);
        }}
        onDuplicate={duplicate}
        onDelete={remove}
      />
      <PasteDialog
        open={sheet === "paste"}
        onClose={() => setSheet(null)}
        onUse={(rows) => {
          takeRows(rows);
          toast.success(t("Loaded {rows}", { rows: rowCount(Math.min(rows.length, MAX_ROWS)) }));
        }}
      />
      <EmbedDialog open={sheet === "embed"} onClose={() => setSheet(null)} out={out} />
      {field}
    </WorkContext>
  );
}
