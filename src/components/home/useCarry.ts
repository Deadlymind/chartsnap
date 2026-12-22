"use client";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { blankDoc, replaceData } from "@/lib/chart/document";
import type { Trimmed } from "@/lib/chart/parse";
import { dataRows, leftOut } from "@/lib/chart/presentation";
import { handOver } from "@/lib/chart/storage";

/** Takes a table or a file that turned up on the front page to the editor. */
export function useCarry() {
  const router = useRouter();
  return useCallback(
    (what: Trimmed | File) => {
      if (what instanceof File) handOver(what);
      else {
        const doc = replaceData(blankDoc(), what.rows);
        handOver(doc);
        toast.success(t("Pasted {rows}", { rows: dataRows(doc.data) }), { description: leftOut(what) });
      }
      router.push("/editor/");
    },
    [router],
  );
}
