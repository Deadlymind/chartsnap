"use client";
import { useEffect, useState } from "react";
import { t } from "@/i18n";
import { copy, readableSize, save, toast } from "@/kit";
import { embedPage } from "@/lib/chart/export";
import { Dialog } from "../../ui/Dialog";
import type { Exports } from "../useExports";
import { useWork } from "../work";

function Code({ out }: { out: Exports }) {
  const { scene, told } = useWork();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { snippet } = out;
  useEffect(() => {
    let here = true;
    snippet().then(
      (text) => here && setCode(text),
      () => here && toast.error("The file could not be made."),
    );
    return () => {
      here = false;
    };
  }, [snippet]);
  return (
    <>
      <textarea className="area paste" readOnly dir="ltr" spellCheck={false} aria-label="Embed code (HTML)" value={code ?? ""} onFocus={(event) => event.currentTarget.select()} />
      <p className="hint" role="status" translate="no">
        {code === null ? t("Making the code…") : copied ? t("Embed code copied") : t("{size}, scales to the width of its container, up to {width}px", { size: readableSize(new Blob([code]).size), width: scene.width })}
      </p>
      <div className="actions">
        <button type="button" className="btn" disabled={code === null} onClick={() => code && save(new Blob([embedPage(code, told.title || scene.summary)], { type: "text/html;charset=utf-8" }), out.file("html"))}>
          Download .html
        </button>
        <button type="button" className="btn" data-tone="main" disabled={code === null} onClick={() => code && void copy(code, t("Embed code copied")).then(setCopied)}>
          Copy code
        </button>
      </div>
    </>
  );
}

export function EmbedDialog({ open, onClose, out }: { open: boolean; onClose: () => void; out: Exports }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Embed this chart"
      intro="Paste this into any web page. It is self-contained: the chart is inline SVG with a small script for hover tooltips, and it loads nothing from ChartSnap or anywhere else."
    >
      <Code out={out} />
    </Dialog>
  );
}
