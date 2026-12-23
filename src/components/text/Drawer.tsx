"use client";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { asideOf, readKey, removeKeys, toast, writeKeys } from "@/kit";
import { loadStyles, storeStyles, type HouseStyle } from "@/lib/chart/house";
import { classicDraft, classicSaves, forgetCharts, loadSaved, onlyClassic, putBack, putBackClassic, storeSaved } from "@/lib/chart/storage";
import type { ChartDoc } from "@/lib/chart/types";
import { DRAFT } from "@/lib/site";

/** The unfinished chart, and the one of another tab that was open at the same time. */
const DRAFTS = [DRAFT, asideOf(DRAFT)];

interface Kept {
  charts: ChartDoc[];
  styles: HouseStyle[];
  /** One for each of DRAFTS, or undefined. */
  drafts: unknown[];
  /** The classic design keeps its own: charts that were deleted here, and one that is open there. */
  classic: ReturnType<typeof classicSaves>;
  classicCharts: number;
  classicOpen: boolean;
}

async function look(): Promise<Kept> {
  const drafts = await Promise.all(DRAFTS.map((key) => readKey(key).catch(() => undefined)));
  return { charts: loadSaved(), styles: loadStyles(), drafts, classic: classicSaves(), classicCharts: onlyClassic().length, classicOpen: classicDraft() !== null };
}

/** What this browser keeps for the visitor, and the way to be rid of it. */
export function Drawer() {
  const [kept, setKept] = useState<Kept | null>(null);
  const refresh = useCallback(() => look().then(setKept), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const clear = async () => {
    // Another tab may have put something away since this page was opened.
    const gone = await look();
    forgetCharts();
    storeStyles([]);
    await removeKeys(DRAFTS).catch(() => undefined);
    await refresh();
    toast.success("Cleared the saved work", {
      action: {
        label: "Undo",
        onClick: () => {
          // What has been saved in the meantime stays.
          putBackClassic(gone.classic);
          storeSaved(gone.charts.reduce(putBack, loadSaved()));
          const styles = loadStyles();
          storeStyles([...styles, ...gone.styles.filter((one) => !styles.some((style) => style.id === one.id))]);
          void look()
            .then(({ drafts }) => writeKeys(DRAFTS.map((key, i) => [key, gone.drafts[i]] as const).filter(([, draft], i) => draft && !drafts[i])))
            .catch(() => undefined)
            .then(refresh);
        },
      },
    });
  };

  const saved = kept ? kept.charts.length + kept.classicCharts : undefined;
  const unfinished = kept ? kept.drafts.filter(Boolean).length + Number(kept.classicOpen) : undefined;
  const empty = saved === 0 && kept?.styles.length === 0 && unfinished === 0;
  return (
    <aside className="drawer" aria-labelledby="drawer">
      <h2 id="drawer">In the drawer on this device</h2>
      <p>This is everything ChartSnap has put away in this browser. Only you can open it.</p>
      <ul>
        <li>
          Saved charts <b>{saved ?? "–"}</b>
        </li>
        <li>
          Unfinished charts <b>{unfinished ?? "–"}</b>
        </li>
        <li>
          House styles <b>{kept ? kept.styles.length : "–"}</b>
        </li>
      </ul>
      <button type="button" className="btn" disabled={!kept || empty} onClick={() => void clear()}>
        <Trash2 size={17} strokeWidth={2} aria-hidden="true" />
        Clear saved work
      </button>
      {empty ? <p className="hint">The drawer is empty.</p> : null}
    </aside>
  );
}
