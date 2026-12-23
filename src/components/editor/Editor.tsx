"use client";
import { ChartNoAxesColumn, Heading, Palette, SlidersHorizontal, StickyNote, Table2, type LucideIcon } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { plural, t } from "@/i18n";
import { toast, useClassicWork, useCommands, useDraft, useHistory, useIntake } from "@/kit";
import { AUTO_STORY, blankDoc, datasetOf, healSpec, takeTable } from "@/lib/chart/document";
import { draw, readSpec } from "@/lib/chart/draw";
import { asKind, isKind } from "@/lib/chart/examples";
import { ACCEPT, type LoadedSheet } from "@/lib/chart/files";
import { doubtOf, factsOf, pickStory, storyOf } from "@/lib/chart/findings";
import type { Trimmed } from "@/lib/chart/parse";
import { chartName, dataRows, duplicateDoc, editSpec, namedDoc, presentData } from "@/lib/chart/presentation";
import { readInBackground } from "@/lib/chart/reader";
import { SAMPLES, findSample, sampleDoc } from "@/lib/chart/samples";
import { classicDraft, loadSaved, normalizeDoc, putBack, savedCharts, shelve, storeSaved, takeHandover } from "@/lib/chart/storage";
import { uid, type ChartDoc, type ChartSpec } from "@/lib/chart/types";
import { DRAFT } from "@/lib/site";
import { useLocale } from "@/use-locale";
import { arrived } from "../arrived";
import { useMeasure } from "../chart/measure";
import { usePastedTable } from "../usePastedTable";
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
/** When this page itself has saved something. Whatever else lies among the saved charts comes from another tab. */
const own = new Set<number>();
const NOTHING: ChartDoc[] = [];
/** Workbooks whose other sheets can still be chosen. */
const BOOKS = 3;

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
  const { value: doc, set: commit, amend, undo, redo, canUndo, canRedo, reset } = useHistory<ChartDoc>(START);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [panel, setPanel] = useState<Panel>("headline");
  const [part, setPart] = useState<Part>("headline");
  /** Without a height of its own the table takes a share of the window. */
  const [table, setTable] = useState<{ open: boolean; height?: number }>({ open: true });
  const [writing, setWriting] = useState(false);
  const [lit, setLit] = useState<{ row: number } | null>(null);
  const [note, setNote] = useState<{ id: string } | null>(null);
  const [books, setBooks] = useState<{ id: string; name: string; sheets: LoadedSheet[] }[]>([]);
  const book = books.find((one) => one.id === doc.sheet?.book);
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
  const { found, spec: told } = reading;
  const write = useCallback(
    (title: string, label?: string) => {
      const { story } = spec;
      set({ title, story: story && (story.color || story.mark) ? { ...story, title: false } : null, checked: factsOf(title, spec, ds, found) }, label);
    },
    [spec, ds, found, set],
  );
  const doubt = useMemo(() => doubtOf(late.spec, late.ds, found), [late, found]);
  const work = useMemo<Work>(() => {
    const story = spec.story ? pickStory(found, spec.story.id) : (found[0] ?? null);
    const focus = spec.story?.color ? (story?.focus ?? null) : spec.focus;
    return { doc, data, ds, spec, told, found, story, doubt, lit: focus, scene, edit, set, write, tell: (finding) => set({ story: storyOf(found, finding) }) };
  }, [doc, data, ds, spec, told, found, doubt, scene, edit, set, write]);

  // A chart without a name of its own is saved under its headline.
  const title = (doc.seededName && doc.name === "Untitled chart" && told.title.trim()) || chartName(doc);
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
  /** Starts a chart from a table. It is a new one, so it does not take over the name of the last. */
  const take = (table: Trimmed, name?: string, from?: ChartDoc["sheet"]) => {
    const { doc: next, said } = takeTable({ ...doc, name: "Untitled chart", seededName: true, copies: undefined }, table, name);
    open({ ...next, id: uid(), sheet: from });
    return { rows: dataRows(next.data), said };
  };
  const paste = (table: Trimmed) => {
    const { rows, said } = take(table);
    arrived({ table, rows, said });
  };

  const openFile = async (file: File) => {
    try {
      const sheets = await readInBackground(file);
      const name = file.name.replace(/\.[^.]+$/, "");
      const id = uid();
      const { rows, said } = take(sheets[0], name, sheets.length > 1 ? { book: id, at: 0 } : undefined);
      if (sheets.length > 1) {
        setBooks((now) => [{ id, name, sheets }, ...now].slice(0, BOOKS));
        said.unshift(plural(sheets.length - 1, "The file has {count} more worksheet. Choose it above the table.", "The file has {count} more worksheets. Choose one above the table."));
      }
      arrived({ table: sheets[0], rows, said, file: file.name });
    } catch (error) {
      toast.error(t("{file} could not be opened", { file: file.name }), { description: t(error instanceof Error ? error.message : "That file could not be read.") });
    }
  };
  const { pick, field } = useIntake({ accept: ACCEPT, dropText: t("Drop it here to chart it"), onFiles: ([file]) => void openFile(file) });
  const opener = useRef(openFile);
  useEffect(() => {
    opener.current = openFile;
  });
  const turnTo = (at: number) => {
    if (!book) return;
    const { doc: next, said } = takeTable(doc, book.sheets[at], book.name);
    commit({ ...next, sheet: { book: book.id, at } });
    arrived({ table: book.sheets[at], rows: dataRows(next.data), said, file: book.sheets[at].name });
  };

  const store = (list: ChartDoc[]) => {
    if (storeSaved(list)) return true;
    toast.error("Could not save. Your browser's storage for this site is full or switched off.");
    return false;
  };
  const keep = () => {
    const kept: ChartDoc = { ...namedDoc(doc), updatedAt: Date.now() };
    const { list, other } = shelve(loadSaved(), kept, doc.updatedAt, own);
    if (!store(list)) return;
    own.add(kept.updatedAt);
    const now = { ...doc, updatedAt: kept.updatedAt };
    stored.add(now);
    amend(now);
    toast.success("Chart saved in this browser", { id: "kept", description: other ? t("The saved chart had changed since you opened it. That version is kept as “{name}”.", { name: chartName(other) }) : t("Open it again from Saved charts.") });
  };
  const duplicate = (from: ChartDoc) => {
    const copy = duplicateDoc(from);
    if (!store([copy, ...loadSaved()])) return;
    stored.add(copy);
    own.add(copy.updatedAt);
    open(copy);
    toast.success("Duplicate created", { description: t('You are now editing "{name}".', { name: chartName(copy) }) });
  };
  const remove = (gone: ChartDoc) => {
    const before = loadSaved();
    const at = before.findIndex((one) => one.id === gone.id);
    return store(before.filter((one) => one.id !== gone.id)) ? () => void store(putBack(loadSaved(), gone, at)) : undefined;
  };
  const safe = stored.has(doc) && saved.some((one) => one.id === doc.id && one.updatedAt === doc.updatedAt);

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
    const first = sample ? (isKind(kind) ? asKind(sampleDoc(sample), kind) : sampleDoc(sample)) : takeHandover();
    if (!first) return;
    brought.current = true;
    if (first instanceof File) {
      void opener.current(first);
      return;
    }
    if (sample) untouched.add(first);
    reset(first);
  }, [reset]);
  /** The first draft comes by itself. One that comes later was asked for: it is the work of another tab. */
  const given = useRef(false);
  const draft = useDraft<ChartDoc>(DRAFT, untouched.has(doc) ? null : doc, (value) => {
    const found = normalizeDoc(value);
    const chosen = given.current;
    given.current = true;
    if (!found) return;
    if (chosen) {
      open(found);
      return;
    }
    if (!brought.current && untouched.has(doc) && !canUndo) {
      reset(found);
      return;
    }
    // Until something is changed, the draft of last time stays where it is.
    untouched.add(doc);
    toast("Your last chart is still here.", { id: "last", duration: 14_000, action: { label: "Open it", onClick: () => open(found) } });
  });
  /** Nobody has done anything yet, and nobody has brought anything along. */
  const bare = doc === START && !canUndo;
  useClassicWork("chart", {
    ready: draft.ready,
    empty: bare,
    read: classicDraft,
    open: (text) => {
      const found = normalizeDoc(JSON.parse(text));
      if (found) (bare ? reset : open)(found);
    },
  });

  const state = safe
    ? "Saved in this browser"
    : draft.refused
      ? "This browser keeps no unfinished charts"
      : draft.pending
        ? "Saving the draft"
        : draft.savedAt !== null && !untouched.has(doc)
          ? "Draft kept in this browser"
          : "Not saved yet";

  usePastedTable(paste, sheet === null);

  /* ---------------------------------------------------------------- what can be done from anywhere */

  const show = (next: Part) => {
    setPart(next);
    if (next !== "kind" && next !== "data") setPanel(next);
  };
  const takeUpPen = () => {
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
    { id: "pdf", title: t("Download PDF"), group: chart, run: () => void out.pdf(), also: "export page" },
    { id: "print", title: t("Print"), group: chart, keys: "mod+p", run: () => window.print(), also: "pdf paper" },
    { id: "headline", title: t("Write the headline"), group: chart, keys: "h", run: takeUpPen },
    { id: "strongest", title: t("Let the numbers write the headline"), group: chart, run: () => set({ story: AUTO_STORY }), when: found.length > 0 },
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
        <WorkBar actions={actions} out={out} state={state} savedCount={saved.length} />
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
          book={book && doc.sheet ? { names: book.sheets.map((one) => one.name), at: doc.sheet.at } : null}
          onWorksheet={turnTo}
          lit={lit}
        />
        <Inspector panel={panel} onPanel={show} note={note} />
        <nav className="dock" aria-label="Parts of the desk">
          {PARTS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={part === id} onClick={() => show(id)}>
              <Icon size={20} strokeWidth={2} aria-hidden="true" />
              {t(label)}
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
        onUse={paste}
      />
      <EmbedDialog open={sheet === "embed"} onClose={() => setSheet(null)} out={out} />
      {field}
    </WorkContext>
  );
}
