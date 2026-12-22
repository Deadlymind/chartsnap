"use client";
import { useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode, type ToggleEvent } from "react";

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** What stands on the button. */
  face: ReactNode;
  /** Buttons, links and fields, made when the menu opens. Nothing inside a part with data-stay closes it. */
  children: ReactNode;
  menuClass?: string;
}

const items = (sheet: HTMLElement | null) => [...(sheet?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input, select") ?? [])];

/** A button with a menu. It opens below when there is room, above when there is not, and never outside the window. */
export function Menu({ face, children, menuClass = "", ...button }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /** The arrow key that opened the menu also moves into it. */
  const enter = useRef(false);

  const place = () => {
    const box = trigger.current?.getBoundingClientRect();
    const menu = sheet.current;
    if (!box || !menu) return;
    const { offsetWidth: width, offsetHeight: height } = menu;
    const below = box.bottom + 6 + height <= window.innerHeight || box.top < window.innerHeight - box.bottom;
    const start = getComputedStyle(menu).direction === "rtl" ? box.right - width : box.left;
    const left = start + width > window.innerWidth - 8 || start < 8 ? box.right - width : start;
    menu.style.top = `${Math.max(8, Math.min(below ? box.bottom + 6 : box.top - 6 - height, window.innerHeight - height - 8))}px`;
    menu.style.left = `${Math.min(Math.max(8, left), window.innerWidth - width - 8)}px`;
    menu.dataset.placed = "";
  };

  const toggled = (event: ToggleEvent<HTMLDivElement>) => {
    if (event.newState !== "open") return;
    place();
    if (enter.current) items(sheet.current)[0]?.focus();
    enter.current = false;
  };

  const choose = (event: MouseEvent<HTMLDivElement>) => {
    const target = (event.target as Element).closest("button, a");
    if (target && !target.closest("[data-stay]")) sheet.current?.hidePopover();
  };

  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0 || (event.target as Element).matches("select, input:not([type=checkbox])")) return;
    event.preventDefault();
    if (!sheet.current?.matches(":popover-open")) {
      enter.current = true;
      sheet.current?.showPopover();
      return;
    }
    const list = items(sheet.current);
    const at = list.indexOf(document.activeElement as HTMLElement);
    list[(at + step + list.length) % list.length]?.focus();
  };

  return (
    <>
      <button {...button} ref={trigger} type="button" popoverTarget={id} onKeyDown={walk}>
        {face}
      </button>
      <div
        ref={sheet}
        id={id}
        popover="auto"
        className={`menu ${menuClass}`}
        onBeforeToggle={(event) => {
          setOpen(event.newState === "open");
          if (event.newState !== "open") delete event.currentTarget.dataset.placed;
        }}
        onToggle={toggled}
        onClick={choose}
        onKeyDown={walk}
      >
        {open ? children : null}
      </div>
    </>
  );
}
