"use client";
import { SAMPLES, sampleDoc, type Sample } from "@/lib/chart/samples";
import { Dialog } from "../../ui/Dialog";
import { Picture } from "./Picture";

const docs = new Map<string, ReturnType<typeof sampleDoc>>();
/** One document for each sample, so that its picture is drawn once. */
const docOf = (sample: Sample) => {
  let doc = docs.get(sample.id);
  if (!doc) docs.set(sample.id, (doc = sampleDoc(sample)));
  return doc;
};

/** Every sample as a contact sheet. */
export function SamplesDialog({ open, onClose, onOpen }: { open: boolean; onClose: () => void; onOpen: (sample: Sample) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Samples" intro="Every number in these charts is made up. Open one and put your own numbers in." className="wide">
      <ul className="contact">
        {SAMPLES.map((sample) => (
          <li key={sample.id}>
            <button type="button" onClick={() => onOpen(sample)}>
              <Picture doc={docOf(sample)} />
              <strong>{sample.name}</strong>
              <small>{sample.blurb}</small>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
