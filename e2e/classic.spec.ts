// Charts that people save or leave open in one design and look for in the other. Runs with both designs behind the
// real web server.
import { expect, type Page, test } from "@playwright/test";
import { button, listen, open, shows, stored } from "./both/steps";
import { cell, chart, save, savedCharts } from "./desk";

const LIST = "local chartsnap:charts:v1";
const OPEN = "local chartsnap:current:v1";

/** Opens a sample in the classic design, gives it a first number and a name of its own, and saves it. */
async function saveThere(page: Page, sample: string, number: string, name: string) {
  await open(page, `/editor/?sample=${sample}`, "classic");
  await cell(page, 1, "B").fill(number);
  await page.getByRole("textbox", { name: "Chart name" }).fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Chart saved in this browser")).toBeVisible();
}

/** Waits until the classic design has put the open chart away by itself. */
const keptThere = (page: Page, number: string) => expect.poll(async () => (await stored(page))[OPEN] ?? "").toContain(number);

test("charts saved in the classic design are in the new one too, and stay there as they are", async ({ page }) => {
  const faults = listen(page);
  await saveThere(page, "bakery", "4,100", "Bakery in May");
  const first = (await stored(page))[LIST];

  await open(page, "/editor/", "new");
  await (await savedCharts(page, 1)).getByRole("button", { name: /^Bakery in May/ }).click();
  await expect(chart(page, /Highest: Sourdough loaf: 4,100/)).toBeVisible();
  await cell(page, 1, "B").fill("5,200");
  await save(page);
  expect((await stored(page))[LIST]).toBe(first);

  // One more there, which writes the whole list again: it arrives here, and nothing comes twice.
  await saveThere(page, "revenue", "77", "Revenue so far");
  const second = (await stored(page))[LIST];
  await open(page, "/editor/", "new");
  const list = await savedCharts(page, 2);
  await expect(list.getByRole("button", { name: /^Revenue so far/ })).toBeVisible();
  await list.getByRole("button", { name: /^Bakery in May/ }).click();
  await expect(chart(page, /Highest: Sourdough loaf: 5,200/)).toBeVisible();

  // Deleted here, it is still there.
  await (await savedCharts(page, 2)).getByRole("button", { name: "Delete Bakery in May" }).click();
  await page.reload();
  await savedCharts(page, 1);
  expect((await stored(page))[LIST]).toBe(second);
  await open(page, "/editor/", "classic");
  await page.getByRole("button", { name: /^Saved charts/ }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(2);
  expect(faults).toEqual([]);
});

test("the chart that is open in the classic design opens in the new one, and later changes are offered", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/editor/?sample=bakery", "classic");
  await cell(page, 1, "B").fill("4,100");
  await keptThere(page, "4,100");
  const first = (await stored(page))[OPEN];

  await open(page, "/editor/", "new");
  await expect(chart(page, /Highest: Sourdough loaf: 4,100/)).toBeVisible();
  await cell(page, 2, "B").fill("9,000");
  await expect(page.locator(".bar").getByText("Draft kept in this browser")).toBeVisible();
  expect((await stored(page))[OPEN]).toBe(first);

  // It goes on there, from where it was left there.
  await open(page, "/editor/", "classic");
  await expect(cell(page, 1, "B")).toHaveValue("4,100");
  await expect(cell(page, 2, "B")).not.toHaveValue("9,000");
  await cell(page, 1, "B").fill("4,300");
  await keptThere(page, "4,300");

  // What is open here stays open until the other version is asked for, and is one step back after that.
  await open(page, "/editor/", "new");
  await expect(chart(page, /Highest: Croissant: 9,000/)).toBeVisible();
  await page.getByRole("button", { name: "Open that version" }).click();
  await expect(chart(page, /Highest: Sourdough loaf: 4,300/)).toBeVisible();
  await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
  await expect(chart(page, /Highest: Croissant: 9,000/)).toBeVisible();
  expect(faults).toEqual([]);
});

test("a chart somebody works on in the classic design stays open, and the new design opens beside it", async ({ page, context }) => {
  const faults = listen(page);
  await open(page, "/editor/?sample=bakery", "classic");
  await cell(page, 1, "B").fill("4,100");
  // Right after typing, before the classic design has put the chart away.
  const [beside] = await Promise.all([context.waitForEvent("page"), button(page, "classic").filter({ visible: true }).first().click()]);
  await shows(beside, "new");
  await shows(page, "classic");
  await expect(cell(page, 1, "B")).toHaveValue("4,100");
  await keptThere(page, "4,100");
  await beside.reload();
  await expect(chart(beside, /Highest: Sourdough loaf: 4,100/)).toBeVisible();
  expect(faults).toEqual([]);
});

test("clearing the saved work empties both designs, and Undo brings both back", async ({ page }) => {
  const faults = listen(page);
  await saveThere(page, "bakery", "4,100", "Bakery in May");
  await keptThere(page, "Bakery in May");
  const before = await stored(page);
  await open(page, "/privacy/", "new");
  const drawer = page.getByRole("complementary", { name: "In the drawer on this device" });
  await expect(drawer).toContainText("Saved charts 1");
  await drawer.getByRole("button", { name: "Clear saved work" }).click();
  await expect(drawer.getByText("The drawer is empty.")).toBeVisible();
  const cleared = await stored(page);
  expect([cleared[LIST], cleared[OPEN]]).toEqual([undefined, undefined]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(drawer).toContainText("Saved charts 1");
  const after = await stored(page);
  expect([after[LIST], after[OPEN]]).toEqual([before[LIST], before[OPEN]]);
  await open(page, "/editor/", "classic");
  await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue("Bakery in May");
  await expect(cell(page, 1, "B")).toHaveValue("4,100");
  expect(faults).toEqual([]);
});

test("the classic design knows thousands with a dot from decimals", async ({ page }) => {
  const faults = listen(page);
  const paste = async (rows: string[], words: string[]) => {
    const [begin, field, use] = words;
    await page.getByRole("button", { name: begin, exact: true }).click();
    await page.getByRole("textbox", { name: field }).fill(rows.join("\n"));
    await page.getByRole("button", { name: use, exact: true }).click();
  };
  const english = ["Paste data", "Data to paste", "Use this data"];
  await open(page, "/editor/?lang=en", "classic");
  // 950 beside 1.250 and 12.400: the dot stands between thousands.
  await paste(["City\tVisitors", "Bonn\t1.250", "Kiel\t950", "Ulm\t12.400"], english);
  await expect(page.getByText("Detected: 1.234,5 (decimal comma)")).toBeVisible();
  await paste(["Rate\tDollars", "Monday\t1.125", "Tuesday\t1.131"], english);
  await expect(page.getByText("Detected: 1,234.5 (decimal point)")).toBeVisible();
  // Nothing in this table tells. On a German page they are thousands, too.
  const german = (await (await page.request.get("/locales/de.json")).json()) as Record<string, string>;
  await open(page, "/editor/?lang=de", "classic");
  await paste(["Stadt\tBesucher", "Bonn\t1.250", "Ulm\t12.400"], english.map((words) => german[words]));
  await expect(page.getByText(german["Detected: 1.234,5 (decimal comma)"])).toBeVisible();
  expect(faults).toEqual([]);
});
