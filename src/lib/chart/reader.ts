import { MAX_FILE_BYTES, isWorkbook, readDataFile, type LoadedSheet } from "./files";

/** From this size on a text file is read in the background too. */
const LARGE = 400_000;

/** Reads a data file without holding up the page: workbooks and large files go to a worker. */
export async function readInBackground(file: File): Promise<LoadedSheet[]> {
  if (file.size > MAX_FILE_BYTES || typeof Worker === "undefined" || (file.size < LARGE && !isWorkbook(file.name))) return readDataFile(file);
  let worker: Worker;
  try {
    worker = new Worker(new URL("./files.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return readDataFile(file);
  }
  try {
    const answer = await new Promise<{ sheets?: LoadedSheet[]; error?: string } | null>((resolve) => {
      worker.onmessage = ({ data }: MessageEvent<{ sheets?: LoadedSheet[]; error?: string }>) => resolve(data);
      // A worker that does not start says so here. The page then reads the file itself.
      worker.onerror = () => resolve(null);
      worker.postMessage(file);
    });
    if (!answer) return await readDataFile(file);
    if (!answer.sheets) throw new Error(answer.error);
    return answer.sheets;
  } finally {
    worker.terminate();
  }
}
