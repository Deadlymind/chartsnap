"use client";
import { ChevronDown, ClipboardPaste, Code, CopyPlus, FilePlus, FileSpreadsheet, FileText, FolderOpen, Image as ImageIcon, LayoutGrid, Printer, Redo2, Save, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { chartName } from "@/lib/chart/presentation";
import { Menu } from "../ui/Menu";
import type { Exports } from "./useExports";
import { useWork } from "./work";

export interface Actions {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  fresh: () => void;
  pickFile: () => void;
  paste: () => void;
  samples: () => void;
  saved: () => void;
  keep: () => void;
  duplicate: () => void;
  embed: () => void;
}

interface Props {
  actions: Actions;
  out: Exports;
  /** Whether this browser keeps the chart, in words. Saving itself is announced by a message. */
  state: string;
  savedCount: number;
}

const Item = ({ icon, children, note, onClick, disabled }: { icon: ReactNode; children: ReactNode; note?: string; onClick: () => void; disabled?: boolean }) => (
  <button type="button" onClick={onClick} disabled={disabled}>
    {icon}
    <span>
      {children}
      {note ? <small translate="no">{note}</small> : null}
    </span>
  </button>
);

const look = { size: 18, strokeWidth: 2, "aria-hidden": true } as const;

/** The name of the chart, where it comes from and where it goes. The way out always stands at the end. */
export function WorkBar({ actions, out, state, savedCount }: Props) {
  const { doc, scene, edit } = useWork();
  const file = { name: out.file("png"), type: "image/png" };
  const size = (scale: number) => `${scene.width * scale} × ${scene.height * scale} px`;
  const sources = (
    <>
      <Item icon={<FilePlus {...look} />} onClick={actions.fresh}>
        New chart
      </Item>
      <Item icon={<FileSpreadsheet {...look} />} onClick={actions.pickFile} note="CSV, TSV, XLSX, XLS, ODS">
        Open file
      </Item>
      <Item icon={<ClipboardPaste {...look} />} onClick={actions.paste}>
        Paste data
      </Item>
      <hr />
      <Item icon={<FolderOpen {...look} />} onClick={actions.saved}>
        {t("Saved charts ({count})", { count: savedCount })}
      </Item>
      <Item icon={<CopyPlus {...look} />} onClick={actions.duplicate}>
        Duplicate this chart
      </Item>
    </>
  );
  return (
    <div className="bar">
      <div className="bar-name">
        <input
          aria-label="Chart name"
          placeholder="Untitled chart"
          data-user-content=""
          dir="auto"
          autoComplete="off"
          spellCheck={false}
          value={chartName(doc)}
          onChange={(event) => {
            const name = event.currentTarget.value;
            edit((now) => ({ ...now, name, seededName: false, copies: undefined }), "name");
          }}
        />
        <p>{state}</p>
      </div>
      <div className="bar-steps">
        <button type="button" className="icon" aria-label="Undo" title={t("Undo")} disabled={!actions.canUndo} onClick={actions.undo}>
          <Undo2 {...look} size={20} />
        </button>
        <button type="button" className="icon" aria-label="Redo" title={t("Redo")} disabled={!actions.canRedo} onClick={actions.redo}>
          <Redo2 {...look} size={20} />
        </button>
      </div>
      <div className="bar-files">
        <button type="button" className="btn small" onClick={actions.samples}>
          Samples
        </button>
        <Menu className="btn small" face={<>Open <ChevronDown {...look} size={16} /></>}>
          {sources}
        </Menu>
        <button type="button" className="btn small" onClick={actions.keep}>
          Save
        </button>
      </div>
      <Menu className="icon bar-more" aria-label="Chart file" face={<FolderOpen {...look} size={20} />}>
        <Item icon={<Save {...look} />} onClick={actions.keep}>
          Save
        </Item>
        <Item icon={<LayoutGrid {...look} />} onClick={actions.samples}>
          Samples
        </Item>
        {sources}
      </Menu>
      <div className="bar-out">
        <span className="bar-send">
          <SendMenu like={file} make={out.picture} className="btn small" />
        </span>
        <div className="split">
          <button type="button" className="btn small" data-tone="main" disabled={out.busy} onClick={() => void out.png(out.usual)}>
            Download PNG
          </button>
          <Menu className="btn small" data-tone="main" aria-label="All formats" face={<ChevronDown {...look} />}>
            {[1, 2, 3, 4].map((scale) => (
              <Item key={scale} icon={<ImageIcon {...look} />} disabled={scale > out.most} note={scale > out.most ? t("Too large for this browser") : size(scale)} onClick={() => void out.png(scale)}>
                <span translate="no">PNG {scale}×</span>
              </Item>
            ))}
            <hr />
            <Item icon={<ImageIcon {...look} />} onClick={() => void out.svg()} note={t("Vector with editable text")}>
              <span translate="no">SVG</span>
            </Item>
            <Item icon={<FileText {...look} />} onClick={() => void out.pdf()} note={t("One page as large as the chart")}>
              <span translate="no">PDF</span>
            </Item>
            <Item icon={<Printer {...look} />} onClick={() => window.print()} note={t("On paper, or as a PDF with text you can select")}>
              Print
            </Item>
            <Item icon={<ClipboardPaste {...look} />} onClick={() => void out.copyImage()}>
              Copy image
            </Item>
            <Item icon={<Code {...look} />} onClick={() => void out.copySvg()}>
              Copy SVG code
            </Item>
            <Item icon={<Code {...look} />} onClick={actions.embed}>
              Embed code (HTML)
            </Item>
            <Item icon={<FileSpreadsheet {...look} />} onClick={out.csv}>
              Cleaned data (CSV)
            </Item>
            <div className="bar-send-inside" data-stay="">
              <SendMenu like={file} make={out.picture} className="btn small" />
            </div>
          </Menu>
        </div>
      </div>
    </div>
  );
}
