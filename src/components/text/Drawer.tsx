"use client";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { readKey, removeKey, toast, writeKey } from "@/kit";
import { loadStyles, storeStyles, type HouseStyle } from "@/lib/chart/house";
import { forgetCharts, loadSaved, storeSaved } from "@/lib/chart/storage";
import type { ChartDoc } from "@/lib/chart/types";
import { DRAFT } from "@/lib/site";

interface Kept {
  charts: ChartDoc[];
  styles: HouseStyle[];
  draft: unknown;
}

async function look(): Promise<Kept> {
  return { charts: loadSaved(), styles: loadStyles(), draft: await readKey(DRAFT).catch(() => undefined) };
}

/** What this browser keeps for the visitor, and the way to be rid of it. */
export function Drawer() {
  const [kept, setKept] = useState<Kept | null>(null);
  const refresh = useCallback(() => look().then(setKept), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const clear = async () => {
    if (!kept) return;
    forgetCharts();
    storeStyles([]);
    await removeKey(DRAFT).catch(() => undefined);
    await refresh();
    toast.success("Cleared the saved work", {
      action: {
        label: "Undo",
        onClick: () => {
          storeSaved(kept.charts);
          storeStyles(kept.styles);
          void (kept.draft ? writeKey(DRAFT, kept.draft) : Promise.resolve()).catch(() => undefined).then(refresh);
        },
      },
    });
  };

  const empty = !!kept && kept.charts.length === 0 && kept.styles.length === 0 && !kept.draft;
  return (
    <aside className="drawer" aria-labelledby="drawer">
      <h2 id="drawer">In the drawer on this device</h2>
      <p>This is everything ChartSnap has put away in this browser. Only you can open it.</p>
      <ul>
        <li>
          Saved charts <b>{kept ? kept.charts.length : "–"}</b>
        </li>
        <li>
          Unfinished chart <b>{kept ? (kept.draft ? 1 : 0) : "–"}</b>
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
