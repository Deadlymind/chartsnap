"use client";
import { Table2 } from "lucide-react";
import { useMemo } from "react";
import type { DataState } from "@/lib/chart/types";
import { doubtsOf } from "@/lib/chart/doubts";
import { useWork } from "./work";

/** Asks about a number or a date that the table leaves open: 1.250 is a thousand here and one and a quarter there. */
export function TableCheck() {
  const { doc, ds, edit } = useWork();
  const [doubt] = useMemo(() => doubtsOf(doc.data, ds), [doc.data, ds]);
  const settle = (patch: Partial<DataState>) => edit((now) => ({ ...now, data: { ...now.data, ...patch } }));
  return (
    <div className="query" role="status">
      {doubt ? (
        <>
          <Table2 size={20} strokeWidth={2} aria-hidden="true" />
          <p>
            <strong>Is the table read right?</strong> <span translate="no">{doubt.text}</span>
          </p>
          <div>
            <button type="button" className="btn small" onClick={() => settle(doubt.right)}>
              That is right
            </button>
            <button type="button" className="btn small" translate="no" onClick={() => settle(doubt.wrong)}>
              {doubt.other}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
