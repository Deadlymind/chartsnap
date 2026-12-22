import Link from "next/link";
import { cn } from "@/lib/utils";

/** Three rising bars inside a camera viewfinder: a chart, snapped. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <path
        d="M6 11V8.5A2.5 2.5 0 0 1 8.5 6H11M21 6h2.5A2.5 2.5 0 0 1 26 8.5V11M26 21v2.5a2.5 2.5 0 0 1-2.5 2.5H21M11 26H8.5A2.5 2.5 0 0 1 6 23.5V21"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        className="stroke-brand-foreground"
        opacity=".75"
      />
      <rect x="10" y="16" width="3.2" height="6" rx="1" className="fill-brand-foreground" />
      <rect x="14.4" y="12.5" width="3.2" height="9.5" rx="1" className="fill-brand-foreground" />
      <rect x="18.8" y="9.5" width="3.2" height="12.5" rx="1" fill="#ffd166" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[17px] font-bold tracking-tight", className)}>
      <LogoMark />
      <span>
        Chart<span className="text-brand">Snap</span>
      </span>
    </Link>
  );
}
