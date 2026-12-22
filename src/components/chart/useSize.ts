"use client";
import { useCallback, useRef, useState } from "react";

export interface Size {
  width: number;
  height: number;
}

/** The size of an element in whole pixels, or `start` until it has been measured. */
export function useSize<E extends HTMLElement>(start: Size): [ref: (element: E | null) => void, size: Size, measured: boolean] {
  const [size, setSize] = useState<Size | null>(null);
  const watching = useRef<ResizeObserver | null>(null);
  const ref = useCallback((element: E | null) => {
    watching.current?.disconnect();
    watching.current = null;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width > 0 && height > 0) setSize((old) => (old && old.width === width && old.height === height ? old : { width, height }));
    });
    observer.observe(element);
    watching.current = observer;
  }, []);
  return [ref, size ?? start, size !== null];
}
