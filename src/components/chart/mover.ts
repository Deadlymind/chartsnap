import { between, MOST_MARKS, pairMarks, pathOf, settle, standingOf, type Standing, type Tween } from "@/lib/chart/morph";
import type { Mark } from "@/lib/chart/render";

const NS = "http://www.w3.org/2000/svg";
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Moves the marks of one drawing to their places in the next. It owns one <g> above the chart and
 * starts from wherever the marks are, so a second change in the middle of a move picks them up there.
 */
export class Mover {
  private standing: Standing | null = null;
  private frame = 0;

  /** `host` gets data-moving while the real marks wait below. */
  constructor(
    private readonly layer: SVGGElement,
    private readonly host: HTMLElement,
  ) {}

  /** Takes note of a drawing without moving anything. */
  place(marks: Mark[]): void {
    this.stop();
    this.standing = marks.length <= MOST_MARKS ? standingOf(marks) : null;
  }

  move(marks: Mark[], duration: number): void {
    const before = this.standing;
    if (!before || marks.length === 0 || marks.length > MOST_MARKS || calm()) return this.place(marks);
    cancelAnimationFrame(this.frame);
    const tweens = pairMarks(before, marks);
    const paths = tweens.map((tween) => {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", pathOf(tween.from));
      path.style.fill = tween.fillFrom;
      path.style.transition = `fill ${duration}ms linear`;
      return path;
    });
    this.layer.replaceChildren(...paths);
    this.host.dataset.moving = "";
    // The browser works out the colours between the two, whatever they are made of.
    void this.layer.getBoundingClientRect();
    tweens.forEach((tween, i) => (paths[i].style.fill = tween.fillTo));
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const share = Math.min(1, (now - start) / duration);
      const eased = settle(share);
      this.standing = new Map();
      tweens.forEach((tween, i) => this.show(tween, paths[i], eased));
      if (share < 1) this.frame = requestAnimationFrame(step);
      else this.place(marks);
    };
    this.frame = requestAnimationFrame(step);
  }

  private show(tween: Tween, path: SVGPathElement, share: number): void {
    const outline = between(tween.from, tween.to, share);
    path.setAttribute("d", pathOf(outline));
    if (tween.fade === "out") path.style.opacity = String(1 - share);
    else this.standing?.set(tween.key, { outline, fill: tween.fillTo });
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    delete this.host.dataset.moving;
    this.layer.replaceChildren();
  }
}
