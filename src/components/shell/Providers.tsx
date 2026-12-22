"use client";
import { ThemeProvider } from "next-themes";
import { Kit } from "@/kit";
import { pages } from "@/lib/site";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
      <Kit app="chartsnap" pages={pages} />
    </ThemeProvider>
  );
}
