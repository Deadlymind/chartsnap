"use client";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { t } from "@/i18n";
import { blankDoc, takeTable } from "@/lib/chart/document";
import type { Trimmed } from "@/lib/chart/parse";
import { dataRows } from "@/lib/chart/presentation";
import { handOver } from "@/lib/chart/storage";
import { arrived } from "../arrived";

/** Takes a table or a file that turned up on the front page to the editor. */
export function useCarry() {
  const router = useRouter();
  return useCallback(
    (what: Trimmed | File) => {
      if (what instanceof File) handOver(what);
      else {
        const { doc, said } = takeTable(blankDoc(), what);
        handOver(doc);
        arrived(t("Pasted {rows}", { rows: dataRows(doc.data) }), what, said);
      }
      router.push("/editor/");
    },
    [router],
  );
}
