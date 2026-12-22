"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** A sentence under the title. */
  intro?: string;
  children: ReactNode;
  className?: string;
}

/** A sheet that lies on top of the page until it is closed with its button, Escape or a click beside it. */
export function Dialog({ open, onClose, title, intro, children, className = "" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open === open) return;
    if (open) {
      dialog.showModal();
      // The browser puts the cursor on the close button, unless the sheet says where the work starts.
      dialog.querySelector<HTMLElement>("[data-first]")?.focus();
    } else dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      aria-labelledby={id}
      onClose={onClose}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {open ? (
        <>
          <header>
            <h2 id={id}>{title}</h2>
            <button type="button" className="icon" aria-label="Close" onClick={() => ref.current?.close()}>
              <X size={20} strokeWidth={2} aria-hidden="true" />
            </button>
          </header>
          <div className="body">
            {intro ? <p className="intro">{intro}</p> : null}
            {children}
          </div>
        </>
      ) : null}
    </dialog>
  );
}
