// What must never go wrong: a number that is read as another one, work that is lost on the way,
// and a file that is not what its button says. Every right value here was worked out by hand.
import { expect, test } from "@playwright/test";
import { cell, chart, csv, openFile, paste, pasteTable, save, savedCharts, savedFile, tableQuery } from "./desk";
import { settle, shoot, sizes, watch } from "./site";

/** Four towns the way a German table writes them. Together 17,700, of which West has 70%. */
const TOWNS = "Region\tSales\nNord\t1.250\nSüd\t950\nWest\t12.400\nOst\t3.100";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
});

test.describe("a table on its way to a chart", () => {
  test("keeps its thousands, says how it reads them, and takes no for an answer", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await pasteTable(page, TOWNS);
    await expect(chart(page, /“West made up 70% of the total”.*Highest: West: 12\.400\. Lowest: Süd: 950\./)).toBeVisible();
    const query = tableQuery(page);
    await expect(query).toContainText("Is the table read right?");
    await expect(query).toContainText("“1.250” in the table is read as 1250, not as 1.25.");
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-table-query");
    await query.getByRole("button", { name: "Read it as 1.25" }).click();
    await expect(chart(page, /Highest: Süd: 950,000\. Lowest: Nord: 1,250\./)).toBeVisible();
    await expect(query).toBeEmpty();
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await query.getByRole("button", { name: "That is right" }).click();
    await expect(chart(page, /Highest: West: 12\.400/)).toBeVisible();
    await expect(query).toBeEmpty();
  });

  test("does not count its total as one of the parts", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await pasteTable(page, "Stall\tSold\nTea\t40\nCake\t60\nTotal\t100");
    await expect(page.getByText("The row “Total” adds up the others, so a filter leaves it out.")).toBeVisible();
    await page.getByRole("radiogroup", { name: "Kind of chart" }).getByRole("radio", { name: /^Pie/ }).check();
    const pie = chart(page, /^Pie chart.*Sold by Stall, 2 rows/);
    await expect(pie).toBeVisible();
    // With the total among them these would be 20%, 30% and 50%.
    await expect(pie.locator("text", { hasText: /^40%$/ })).toHaveCount(1);
    await expect(pie.locator("text", { hasText: /^60%$/ })).toHaveCount(1);
  });

  test("gives the chart its title and its source", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await openFile(page, csv("harbour.csv", "Visitors to the harbour,,\n,,\nPort,May,June\nHull,31,40\nWhitby,12,15\nLeith,25,30\nSource: Harbour office,,"));
    const drawing = chart(page, /May and June by Port, 3 rows. Highest: Hull, June: 40. Lowest: Whitby, May: 12./);
    await expect(drawing.locator("text", { hasText: "Visitors to the harbour" })).toHaveCount(1);
    await expect(drawing.locator("text", { hasText: "Source: Harbour office" })).toHaveCount(1);
    await expect(cell(page, 1, "A")).toHaveValue("Hull");
  });

  test("keeps 1,5 in one cell when only a column is pasted", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await pasteTable(page, "Tag;Regen;Wind\nMo;4,5;3\nDi;6,5;4\nMi;2,5;5");
    await expect(cell(page, 1, "B")).toHaveValue("4,5");
    await cell(page, 1, "B").click();
    await paste(page, "1,5\n2,5\n3,5");
    await expect(cell(page, 1, "B")).toHaveValue("1,5");
    await expect(cell(page, 3, "B")).toHaveValue("3,5");
    // The column beside it is as it was.
    await expect(cell(page, 1, "C")).toHaveValue("3");
    await expect(cell(page, 3, "C")).toHaveValue("5");
  });

  test("shows a loss below zero, on the front page too", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const march = page.getByRole("textbox", { name: "Umbrella sales, Mar" });
    await march.fill("-20");
    await expect(chart(page, /Lowest: Mar: −20/)).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-home-loss");
    const bars = await page.locator('.hero .chart-drawing [data-part="marks"] > rect').evaluateAll((all) => all.map((bar) => bar.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
    expect(bars).toHaveLength(8);
    // January stands on zero, March hangs from it.
    expect(Math.abs(bars[2].top - bars[0].bottom)).toBeLessThan(1);
    expect(bars[2].bottom - bars[2].top).toBeGreaterThan(10);
    expect(((bars[0].bottom - bars[0].top) / (bars[2].bottom - bars[2].top)).toFixed(1)).toBe("2.1");
  });

  test("begins an axis where it is told to, however that is written", async ({ page }) => {
    await page.goto("/editor/?sample=revenue");
    await settle(page);
    await page.getByRole("tab", { name: "Chart" }).click();
    const drawing = chart(page, /^Line chart/);
    await expect(drawing.locator("text", { hasText: /^\$0$/ })).toHaveCount(1);
    const [from, to] = ["Axis from", "Axis to"].map((name) => page.getByLabel(name, { exact: true }));
    await to.fill("80,000");
    await expect(drawing.locator("text", { hasText: /^\$80k$/ })).toHaveCount(1);
    await from.fill("4,000");
    await expect(drawing.locator("text", { hasText: /^\$0$/ })).toHaveCount(0);
    await expect(drawing.locator("text", { hasText: /^\$20k$/ })).toHaveCount(1);
    await expect(from).not.toHaveAttribute("aria-invalid", "true");
    await from.fill("four");
    await expect(from).toHaveAttribute("aria-invalid", "true");
  });
});

test.describe("charts kept in the browser", () => {
  test("a deleted one comes back beside everything saved since", async ({ page }) => {
    await page.goto("/editor/?sample=channels");
    await settle(page);
    await save(page);
    await page.goto("/editor/?sample=budget");
    await settle(page);
    await save(page);
    const list = await savedCharts(page, 2);
    const names = async () => list.locator("li strong").allTextContents();
    const [budget, channels] = await names();
    await list.getByRole("button", { name: `Delete ${channels}` }).click();
    await expect(list.getByRole("listitem")).toHaveCount(1);
    // A duplicate is opened at once, and the list is closed.
    await list.getByRole("button", { name: `Duplicate ${budget}` }).click();
    await expect(list).toBeHidden();
    await savedCharts(page, 2);
    await list.getByRole("button", { name: "Undo" }).click();
    await expect(list.getByRole("listitem")).toHaveCount(3);
    expect(await names()).toEqual(expect.arrayContaining([budget, channels]));
    expect(new Set(await names()).size).toBe(3);
  });

  test("two tabs with the same chart both keep their work", async ({ page, context }) => {
    await page.goto("/editor/?sample=bakery");
    await settle(page);
    await save(page);
    const other = await context.newPage();
    await other.setViewportSize(sizes.desktop);
    await other.goto("/editor/");
    await settle(other);
    await (await savedCharts(other, 1)).getByRole("listitem").getByRole("button").first().click();
    await cell(other, 1, "B").fill("3,333");
    await expect(chart(other, /Highest: Sourdough loaf: 3,333/)).toBeVisible();
    await save(other);
    await cell(page, 2, "B").fill("7,777");
    await expect(chart(page, /Highest: Croissant: 7,777/)).toBeVisible();
    await page.keyboard.press("ControlOrMeta+S");
    await expect(page.getByText(/The saved chart had changed since you opened it\. That version is kept as “.+”\./)).toBeVisible();
    const list = await savedCharts(page, 2);
    await list.getByRole("listitem").nth(1).getByRole("button").first().click();
    await expect(chart(page, /Highest: Sourdough loaf: 3,333/)).toBeVisible();
  });
});

test.describe("a file", () => {
  test("is made once, however often its button is pressed", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const made: string[] = [];
    page.on("download", (download) => void made.push(download.suggestedFilename()));
    await page.getByRole("button", { name: "Download PNG" }).dblclick();
    await expect.poll(() => made.length).toBeGreaterThan(0);
    await page.waitForTimeout(2500);
    expect(made).toEqual(["Umbrella sales@2x.png"]);
  });

  test("may be a PDF with one page as large as the chart", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("button", { name: "All formats" }).click();
    const pdf = await savedFile(page, () => page.getByRole("button", { name: /^PDF/ }).click());
    expect(pdf.name).toBe("Umbrella sales.pdf");
    const text = pdf.bytes.toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    // 1280 × 720 pixels at 96 to the inch are 960 × 540 points at 72 to the inch.
    expect(text).toContain("/MediaBox [0 0 960 540]");
    expect(text).toContain("/Width 3840 /Height 2160");
    expect(pdf.bytes.length).toBeGreaterThan(20_000);
    expect(problems).toEqual([]);
  });
});
