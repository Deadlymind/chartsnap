"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const never = () => () => {};

export function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  // The server cannot know the theme, so the first render says nothing about it.
  const known = useSyncExternalStore(never, () => true, () => false);
  const dark = known && resolvedTheme === "dark";
  return (
    <button type="button" className="icon" onClick={() => setTheme(dark ? "light" : "dark")} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
      {dark ? <Sun size={19} strokeWidth={2} aria-hidden="true" /> : <Moon size={19} strokeWidth={2} aria-hidden="true" />}
    </button>
  );
}
