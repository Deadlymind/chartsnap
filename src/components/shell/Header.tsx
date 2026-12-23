"use client";
import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { LoadoutButton } from "@/kit";
import { navLinks } from "@/lib/site";
import { ThemeButton } from "./ThemeButton";

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#2563a8" />
      <path d="M6 30.7L15 23v19H6zM18 21l9 5.5V42h-9zM30 24.6L39 19v23h-9z" fill="#ffffff" />
      <path d="M6 20.2L18 10l9 6 15-10v7.5L27 23l-9-5.5L6 27.7z" fill="#ff9c83" />
    </svg>
  );
}

export function Header() {
  const path = usePathname();
  const links = navLinks.map((link) => (
    <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined}>
      {link.label}
    </Link>
  ));
  return (
    <header className="top">
      <Link href="/" className="brand" translate="no">
        <Mark />
        ChartSnap
      </Link>
      <nav aria-label="Main">{links}</nav>
      <div className="tools">
        <DesignSwitch here="new" />
        <LanguageMenu />
        <ThemeButton />
        <button type="button" className="icon menu-button" popoverTarget="pages" aria-label="Open menu">
          <Menu size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <LoadoutButton />
      </div>
      <nav id="pages" popover="auto" className="menu" aria-label="Pages" onClick={(event) => event.currentTarget.hidePopover()}>
        {links}
        <DesignSwitch here="new" row />
      </nav>
    </header>
  );
}
