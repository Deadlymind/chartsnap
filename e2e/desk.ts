// What the tests of this app do again and again.
import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

export const grid = (page: Page) => page.locator(".data .grid");
export const cell = (page: Page, row: number, column: string) => page.getByRole("textbox", { name: `Row ${row}, column ${column}` });

/** The chart on the page, found by what a screen reader says about it. */
export const chart = (page: Page, says: string | RegExp) => page.getByRole("group", { name: says });

/** Questions under the chart: about the table, and about the headline. */
export const tableQuery = (page: Page) => page.locator(".stage-foot > .query").first();
export const headlineQuery = (page: Page) => page.locator(".stage-foot > .query").last();

/** Presses something that saves a file, and hands the file back. */
export async function savedFile(page: Page, press: () => Promise<unknown>) {
  const [download] = await Promise.all([page.waitForEvent("download"), press()]);
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

export async function openFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open file", exact: true }).click()]);
  await chooser.setFiles(file);
}

export const csv = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });

/** Puts text on the clipboard and pastes it where the cursor is. */
export async function paste(page: Page, text: string) {
  await page.evaluate((words) => navigator.clipboard.writeText(words), text);
  await page.keyboard.press("ControlOrMeta+V");
}

/** Makes a chart from a table in the clipboard, the way a visitor does who has just opened the editor. */
export async function pasteTable(page: Page, text: string) {
  await page.locator("body").click({ position: { x: 700, y: 5 } });
  await paste(page, text);
}

export const save = async (page: Page) => {
  await page.keyboard.press("ControlOrMeta+S");
  await expect(page.locator(".bar").getByText("Saved in this browser")).toBeVisible();
};

/** The list of saved charts, open. */
export async function savedCharts(page: Page, count: number) {
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("button", { name: `Saved charts (${count})` }).click();
  const dialog = page.getByRole("dialog", { name: "Saved charts" });
  await expect(dialog.getByRole("listitem")).toHaveCount(count);
  return dialog;
}
