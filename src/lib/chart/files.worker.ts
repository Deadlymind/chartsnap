/** Reads a file away from the page, so that a large workbook does not hold up the chart. */
import { readDataFile } from "./files";

const scope = self as unknown as { onmessage: ((event: MessageEvent<File>) => void) | null; postMessage: (message: unknown) => void };

scope.onmessage = ({ data }) => {
  readDataFile(data).then(
    (sheets) => scope.postMessage({ sheets }),
    (error: unknown) => scope.postMessage({ error: error instanceof Error ? error.message : "That file could not be read." }),
  );
};
