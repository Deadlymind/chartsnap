"use client";
import { t } from "@/i18n";
import { toast } from "@/kit";
import type { Trimmed } from "@/lib/chart/parse";
import { leftOut } from "@/lib/chart/presentation";

/**
 * Says that a table has arrived, from this file or from the clipboard, and what became of it on the way.
 * The message for the next one takes its place.
 */
export function arrived({ table, rows, said, file }: { table: Trimmed; rows: string; said: string[]; file?: string }): void {
  const cut = leftOut(table);
  const words = [cut, ...said].filter((text) => !!text);
  // Where rows were left out, their number stands in the sentence about that.
  const title = file ? (cut ? t("Opened {file}", { file }) : t("Opened {file} with {rows}", { file, rows })) : cut ? t("Table pasted") : t("Pasted {rows}", { rows });
  toast.success(title, { id: "table", description: words.join(" ") || undefined, duration: words.length > 0 ? 12_000 : undefined });
}
