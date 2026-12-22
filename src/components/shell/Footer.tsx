import Link from "next/link";
import { siteConfig } from "@/lib/site";

export function Footer() {
  return (
    <footer className="foot">
      <div className="line">
        <p className="promise">Your numbers never leave this device. No account, no upload, no tracking.</p>
        <nav aria-label="Footer">
          <ul>
            <li>
              <Link href="/privacy/">Privacy</Link>
            </li>
            <li>
              <Link href="/faq/">FAQ</Link>
            </li>
            <li>
              <a href={siteConfig.source}>Source on GitHub</a>
            </li>
            <li>
              <a href="https://deadlymind.com/en/loadout" translate="no">
                Loadout
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
