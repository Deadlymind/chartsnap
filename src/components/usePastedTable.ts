"use client";
import { useEffect, useRef } from "react";
import { tableOf, type Trimmed } from "@/lib/chart/parse";

/** Takes a table that is pasted on the page itself, outside of every field and dialog. */
export function usePastedTable(take: (table: Trimmed) => void, listening = true) {
  const taker = useRef<((table: Trimmed) => void) | null>(null);
  useEffect(() => {
    taker.current = listening ? take : null;
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (!taker.current || (event.target as Element | null)?.closest?.("input, textarea, select, dialog, [contenteditable]") || !/[\t\n\r]/.test(text.trim())) return;
      const table = tableOf(text);
      if (table.rows.length < 2) return;
      event.preventDefault();
      taker.current(table);
    };
    // Before the shared handler for files, because copied cells carry a picture of themselves.
    window.addEventListener("paste", paste, true);
    return () => window.removeEventListener("paste", paste, true);
  }, []);
}
