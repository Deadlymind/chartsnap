"use client";

import { useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { Editor } from "./editor";

const subscribe = () => () => {};

/**
 * The editor reads saved work from localStorage, so it only renders in the browser.
 * `?sample=…` opens one of the bundled samples; changing it remounts the editor.
 */
export function EditorLoader() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const sample = useSearchParams().get("sample");
  if (!ready) {
    return (
      <div className="flex flex-1 items-center justify-center p-10 text-sm text-muted-foreground" role="status">
        Loading the chart maker…
      </div>
    );
  }
  return <Editor key={sample ?? "editor"} sample={sample} />;
}
