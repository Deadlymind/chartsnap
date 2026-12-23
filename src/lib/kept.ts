/** A value in this browser's storage that components can follow with useSyncExternalStore. */
export interface Kept<T> {
  /** The value, read once and again after every change. */
  get: () => T;
  /** Tells when this tab or another one changed it. */
  watch: (listener: () => void) => () => void;
  /** Call after writing. */
  changed: () => void;
}

/** `keys` are the places in the storage that the value is made of. */
export function kept<T>(keys: readonly string[], read: () => T): Kept<T> {
  let known: { value: T } | null = null;
  const listeners = new Set<() => void>();
  const changed = () => {
    known = null;
    for (const listener of listeners) listener();
  };
  const elsewhere = (event: StorageEvent) => {
    if (event.key === null || keys.includes(event.key)) changed();
  };
  return {
    get: () => (known ??= { value: read() }).value,
    changed,
    watch: (listener) => {
      if (listeners.size === 0) {
        known = null;
        window.addEventListener("storage", elsewhere);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener("storage", elsewhere);
      };
    },
  };
}
