"use client";
import { toast } from "@/kit";
import type { Trimmed } from "@/lib/chart/parse";
import { leftOut } from "@/lib/chart/presentation";

/** Says that a table has arrived, and what became of it on the way. The message for the next one takes its place. */
export function arrived(title: string, table: Trimmed, said: string[]): void {
  const words = [leftOut(table), ...said].filter((text) => !!text);
  toast.success(title, { id: "table", description: words.join(" ") || undefined, duration: words.length > 0 ? 12_000 : undefined });
}
