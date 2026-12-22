"use client";
import { PencilLine } from "lucide-react";
import { t } from "@/i18n";
import { factsOf } from "@/lib/chart/findings";
import { useWork } from "./work";

/** Asks about a headline that the numbers no longer back, the way a sub-editor would. */
export function HeadlineCheck() {
  const { spec, ds, found, doubt, set, tell } = useWork();
  return (
    <div className="query" role="status">
      {doubt ? (
        <>
          <PencilLine size={20} strokeWidth={2} aria-hidden="true" />
          <p>
            <strong>Does the headline still hold?</strong>{" "}
            <span translate="no">{doubt.now ? t("The numbers have changed since it was written. They now say: {finding}.", { finding: doubt.now.title }) : t("The numbers have changed since it was written.")}</span>
          </p>
          <div>
            <button type="button" className="btn small" onClick={() => set({ checked: factsOf(spec.title, spec, ds, found) })}>
              It still holds
            </button>
            {doubt.now ? (
              <button type="button" className="btn small" onClick={() => doubt.now && tell(doubt.now)}>
                Use the new one
              </button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
