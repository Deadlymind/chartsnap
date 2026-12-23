// The journeys of this app: from a sample, a file or the clipboard to a chart that is saved, on a
// desk and on a phone, with a mouse and with nothing but the keyboard.
import { expect, test } from "@playwright/test";
import * as XLSX from "xlsx";
import { chart, csv, grid, headlineQuery, openFile, paste, pasteTable, savedFile } from "./desk";
import { overflow, settle, shoot, sizes, watch } from "./site";

test.describe("the header", () => {
  test("has its links on a wide window, and no menu", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    await settle(page);
    const main = page.getByRole("navigation", { name: "Main" });
    for (const name of ["Make a chart", "Chart types", "FAQ", "Privacy"]) await expect(main.getByRole("link", { name })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();
    await expect(page.locator("#pages")).toBeHidden();
  });

  test("has a menu on a phone, which opens, closes and leads on", async ({ page }) => {
    await page.setViewportSize(sizes.phone);
    await page.goto("/");
    await settle(page);
    const menu = page.locator("#pages");
    const button = page.getByRole("button", { name: "Open menu" });
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
    await expect(menu).toBeHidden();
    await button.click();
    await expect(menu).toBeVisible();
    await shoot(page, "chartsnap-phone-menu");
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    // A menu that was left open does not follow onto a wide window.
    await button.click();
    await page.setViewportSize(sizes.desktop);
    await expect(menu).toBeHidden();
    await page.setViewportSize(sizes.phone);
    if (!(await menu.isVisible())) await button.click();
    await menu.getByRole("link", { name: "FAQ" }).click();
    await expect(page).toHaveURL(/\/faq\/$/);
    await expect(menu).toBeHidden();
  });
});

test.describe("the front page", () => {
  test("rewrites the headline when a number changes, and hands the chart over", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page);
    const lead = page.locator(".headline");
    await expect(lead).toHaveText("Umbrella sales doubled after March");
    const march = page.getByRole("textbox", { name: "Umbrella sales, Mar" });
    await march.fill("300");
    await expect(lead).not.toHaveText("Umbrella sales doubled after March");
    const told = await lead.innerText();
    expect(told).toMatch(/\w+ \w+/);
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-home-changed");
    await page.locator(".turns").getByRole("link", { name: "Open this in the editor" }).click();
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(chart(page, told)).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Row 3, column B" })).toHaveValue("300");
    expect(problems).toEqual([]);
  });

  test("lets a bar be pulled to another value", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const april = page.getByRole("textbox", { name: "Umbrella sales, Apr" });
    const bar = await page.locator(".grip .pull").nth(3).boundingBox();
    if (!bar) throw new Error("the fourth bar has no grip");
    await page.mouse.move(bar.x + bar.width / 2, bar.y + 24);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width / 2, bar.y + 180, { steps: 8 });
    await expect(page.locator(".grip[data-near] text")).toHaveText(await april.inputValue());
    await page.waitForTimeout(300);
    await shoot(page, "chartsnap-home-pulled");
    await page.mouse.up();
    await expect(april).not.toHaveValue("81");
    expect(Number(await april.inputValue())).toBeLessThan(70);
    await page.getByRole("button", { name: "Put the numbers back" }).click();
    await expect(april).toHaveValue("81");
  });

  test("prints its numbers beside the average lines in every kind of chart", async ({ page }) => {
    for (const size of ["desktop", "phone"] as const) {
      await page.setViewportSize(sizes[size]);
      await page.goto("/");
      await settle(page);
      for (const kind of ["Bar", "Line", "Area"]) {
        await page.locator(".kinds").getByRole("radio", { name: kind, exact: true }).check();
        await page.waitForTimeout(500);
        const struck = await page.locator(".picture .chart").evaluate((drawing) => {
          const rules = [...drawing.querySelectorAll('[data-part="words"] > line')].map((one) => one.getBoundingClientRect());
          const numbers = [...drawing.querySelectorAll('[data-part="words"] text')].filter((one) => /^\d+$/.test(one.textContent ?? ""));
          if (numbers.length < 8 || rules.length < 2) return ["nothing to look at"];
          const through = (one: Element) => {
            const box = one.getBoundingClientRect();
            const air = box.height * 0.25;
            return rules.some((rule) => rule.left < box.right && rule.right > box.left && rule.top < box.bottom - air && rule.bottom > box.top + air);
          };
          return numbers.filter(through).map((one) => one.textContent);
        });
        expect(struck, `${kind}, ${size}`).toEqual([]);
        await shoot(page, `chartsnap-home-${kind.toLowerCase()}-${size}`);
      }
    }
  });

  test("reads a number written any way, restyles every sheet and leads on from the small ads", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const readings = page.locator(".readings");
    const read = readings.locator("output");
    for (const [written, becomes] of [["1.234,5 €", "1,234.5 €"], ["(20)", "\u221220"], ["14 March 2025", "14 Mar 2025"], ["pigeons", "a name"], ["n/a", "a gap"]]) {
      await readings.getByRole("textbox", { name: "A number, written your way" }).fill(written);
      await expect(read).toHaveText(becomes);
    }
    const sheets = page.locator(".formats > li");
    const paper = sheets.first().locator(".chart-drawing rect").first();
    await expect(paper).toHaveAttribute("fill", "#ffffff");
    await page.getByRole("radio", { name: "Night edition" }).check();
    await expect(paper).toHaveAttribute("fill", "#152536");
    await sheets.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-home-night");
    const png = await savedFile(page, () => sheets.nth(1).getByRole("button", { name: "Download PNG" }).click());
    expect(png.name).toBe("Umbrella sales doubled after March 1080x1080.png");
    expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([1080, 1080]);
    await page.getByRole("link", { name: "Bar", exact: true }).click();
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(chart(page, /^Bar chart .*“Croissants are the best seller”/)).toBeVisible();
  });

  test("charts a copied table on the spot, and takes one from anywhere on the page", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page);
    const reader = page.locator(".reader");
    await expect(reader.getByRole("group", { name: /“17 March stood out at 1,200”/ })).toBeVisible();
    const field = reader.getByRole("textbox", { name: "Paste a table of your own" });
    // The first click takes the whole sample, so that a table can simply be pasted over it.
    await field.click();
    await paste(page, "Month\tBoats\nMay\t12\nJune\t31\nJuly\t48");
    await expect(field).toHaveValue("Month\tBoats\nMay\t12\nJune\t31\nJuly\t48");
    await expect(reader.getByRole("group", { name: /Boats by Month, 3 rows/ })).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-reader");
    await field.fill("not one number here\nnor here");
    await expect(reader.locator(".result")).toContainText("There are no numbers in it yet.");
    await expect(reader.getByRole("button", { name: "Open this in the editor" })).toBeDisabled();
    await field.fill("Month\tBoats\nMay\t12\nJune\t31");
    await reader.getByRole("link", { name: "Open this in the editor" }).click();
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(chart(page, /Boats by Month, 2 rows/)).toBeVisible();
    // On the page itself, outside of every field.
    await page.goto("/");
    await settle(page);
    await page.locator("#lead").click();
    await paste(page, "Bird\tSeen\nWren\t12\nHeron\t3\nRobin\t27");
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(chart(page, /Seen by Bird, 3 rows/)).toBeVisible();
    await expect(page.getByText("Pasted 3 rows")).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("fills its table from a copied column, and opens a file", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const month = (name: string) => page.getByRole("textbox", { name: `Umbrella sales, ${name}` });
    await month("Mar").click();
    await paste(page, "10\n20\n30");
    await expect(month("Mar")).toHaveValue("10");
    await expect(month("Apr")).toHaveValue("20");
    await expect(month("May")).toHaveValue("30");
    await expect(month("Jun")).toHaveValue("79");
    await expect(page.locator(".headline")).not.toHaveText("Umbrella sales doubled after March");
    await page.getByRole("button", { name: "Put the numbers back" }).click();
    await expect(month("Apr")).toHaveValue("81");
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator(".reader").getByRole("button", { name: "Open file" }).click()]);
    await chooser.setFiles(csv("harbour.csv", "Port,Visits\nHull,31\nWhitby,12\nLeith,25"));
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(chart(page, /Visits by Port, 3 rows/)).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue("harbour");
  });

  test("works with nothing but the keyboard, from a number to the editor", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    const january = page.getByRole("textbox", { name: "Umbrella sales, Jan" });
    for (let i = 0; i < 40 && !(await january.evaluate((field) => field === document.activeElement)); i += 1) await page.keyboard.press("Tab");
    await expect(january).toBeFocused();
    await page.keyboard.press("Shift+ArrowUp");
    await expect(january).toHaveValue("52");
    const kinds = page.getByRole("radio", { name: "Column" });
    for (let i = 0; i < 30 && !(await kinds.evaluate((field) => field === document.activeElement)); i += 1) await page.keyboard.press("Tab");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Line" })).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(page.locator(".turns").getByRole("link", { name: "Open this in the editor" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/editor\/$/);
    await expect(chart(page, /^Line chart/)).toBeVisible();
    // In the editor: write the headline, take it back, bring it again.
    await page.locator("body").press("h");
    await expect(page.locator(".headline-field")).toBeFocused();
    await page.keyboard.type("It rained in January");
    await page.keyboard.press("Enter");
    await expect(chart(page, /“It rained in January”/)).toBeVisible();
    await page.keyboard.press("ControlOrMeta+Z");
    await expect(chart(page, /“It rained in January”/)).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+Shift+Z");
    await expect(chart(page, /“It rained in January”/)).toBeVisible();
    const file = await savedFile(page, () => page.keyboard.press("ControlOrMeta+E"));
    expect(file.name).toMatch(/\.png$/);
  });
});

test.describe("the chart maker", () => {
  test("opens a sample, edits, undoes, exports and finds the work again", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("button", { name: "Samples", exact: true }).click();
    const samples = page.getByRole("dialog", { name: "Samples" });
    await expect(samples.getByRole("listitem")).toHaveCount(15);
    await shoot(page, "chartsnap-samples");
    await samples.getByRole("button", { name: /Bakery sales by product/ }).click();
    await expect(samples).toBeHidden();
    await expect(chart(page, /“Croissants are the best seller”/)).toBeVisible();

    const loaf = page.getByRole("textbox", { name: "Row 1, column B" });
    await expect(loaf).toHaveValue("1,840");
    await loaf.fill("4,100");
    await expect(chart(page, /Highest: Sourdough loaf: 4,100/)).toBeVisible();
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await expect(chart(page, /Highest: Croissant: 2,615/)).toBeVisible();
    await page.locator(".bar").getByRole("button", { name: "Redo" }).click();
    await expect(chart(page, /Highest: Sourdough loaf: 4,100/)).toBeVisible();

    const png = await savedFile(page, () => page.getByRole("button", { name: "Download PNG" }).click());
    expect(png.name).toBe("Bakery sales by product@2x.png");
    expect(png.bytes.subarray(1, 4).toString()).toBe("PNG");
    expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([2560, 1440]);
    expect(png.bytes.length).toBeGreaterThan(20_000);

    await page.getByRole("button", { name: "All formats" }).click();
    await shoot(page, "chartsnap-export-menu");
    const svg = await savedFile(page, () => page.getByRole("button", { name: /^SVG/ }).click());
    expect(svg.name).toBe("Bakery sales by product.svg");
    const code = svg.bytes.toString("utf8");
    expect(code).toContain("Croissants are the best seller");
    expect(code).toContain("@font-face");
    expect(code).not.toMatch(/data-h=|<script|https?:\/\/(?!www\.w3\.org)/);
    const parsed = await page.evaluate((text) => new DOMParser().parseFromString(text, "image/svg+xml").querySelector("parsererror")?.textContent ?? "fine", code);
    expect(parsed).toBe("fine");

    await page.getByRole("button", { name: "All formats" }).click();
    const table = await savedFile(page, () => page.getByRole("button", { name: "Cleaned data (CSV)" }).click());
    expect(table.bytes.toString("utf8")).toMatch(/^\uFEFFProduct,Units sold\r?\nSourdough loaf,4100/);

    // The draft is written a moment after the last change.
    await page.waitForTimeout(1500);
    await page.reload();
    await expect(chart(page, /Highest: Sourdough loaf: 4,100/)).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("offers the findings as headlines, and draws their proof", async ({ page }) => {
    await page.goto("/editor/?sample=bakery");
    await settle(page);
    expect(new URL(page.url()).search).toBe("");
    const found = page.locator(".findings > li");
    expect(await found.count()).toBeGreaterThanOrEqual(3);
    await found.filter({ hasText: "made up 25% of the total" }).getByRole("button").first().click();
    await expect(chart(page, /“Croissant made up 25% of the total”/)).toBeVisible();
    // The headline follows the numbers until it is written by hand.
    await page.getByRole("textbox", { name: "Row 2, column B" }).fill("9,000");
    await expect(chart(page, /“Croissant made up 53% of the total”/)).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-finding");
    await page.getByRole("button", { name: "Copy all" }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/Croissant made up 53% of the total\. 9,000 of [\d,]+\.\n/);
    await page.locator(".findings").getByRole("button", { name: /^Add as a note/ }).first().click();
    await page.getByRole("tab", { name: "Notes" }).click();
    expect(await page.locator(".notes > li").count()).toBeGreaterThanOrEqual(1);
    await page.getByRole("tab", { name: "Headline" }).click();
    await page.getByRole("tabpanel").getByRole("textbox", { name: "Headline" }).fill("Butter wins");
    await expect(chart(page, /“Butter wins”/)).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Rewrite it when the numbers change" })).not.toBeChecked();
  });

  test("asks about a headline that the numbers no longer back", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/editor/?sample=bakery");
    await settle(page);
    const query = headlineQuery(page);
    const loaf = page.getByRole("textbox", { name: "Row 1, column B" });
    // A small change is no news.
    await loaf.fill("1,900");
    await expect(chart(page, /“Croissants are the best seller”/)).toBeVisible();
    await page.waitForTimeout(300);
    await expect(query).toBeEmpty();
    await loaf.fill("4,100");
    await expect(query).toContainText("Does the headline still hold?");
    await expect(query).toContainText("Sourdough loaf came out on top with 4,100");
    await expect(page.locator(".pencil")).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, "chartsnap-query");
    await query.getByRole("button", { name: "It still holds" }).click();
    await expect(query).toBeEmpty();
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await query.getByRole("button", { name: "Use the new one" }).click();
    await expect(chart(page, /“Sourdough loaf came out on top with 4,100”/)).toBeVisible();
    await expect(query).toBeEmpty();
    // From now on it follows the numbers by itself.
    await loaf.fill("4,300");
    await expect(chart(page, /“Sourdough loaf came out on top with 4,300”/)).toBeVisible();
    await expect(query).toBeEmpty();
  });

  test("ranks the kinds of chart and turns one into another", async ({ page }) => {
    await page.goto("/editor/?sample=revenue");
    await settle(page);
    const kinds = page.getByRole("radiogroup", { name: "Kind of chart" });
    await expect(kinds.getByRole("radio")).toHaveCount(14);
    await expect(kinds.getByRole("radio").first()).toBeChecked();
    for (const [name, says] of [["Heatmap", /^Heatmap/], ["Small multiples", /^Small multiples/], ["Pie", /^Pie chart/], ["Slope", /^Slope chart/], ["Area", /^Area chart/]] as const) {
      await kinds.getByRole("radio", { name: new RegExp(`^${name}`) }).check();
      await expect(chart(page, says)).toBeVisible();
    }
    // A pie shows one column. The others come back with the next kind that can show them.
    await expect(chart(page, /Starter, Team, and Enterprise by Month/)).toBeVisible();
  });

  test("fits a trend and prints its equation", async ({ page }) => {
    await page.goto("/editor/?sample=meetings");
    await settle(page);
    await page.getByRole("tab", { name: "Chart" }).click();
    await page.getByRole("radio", { name: "Straight line" }).check();
    await expect(page.locator(".trends")).toContainText(/y = /);
    await shoot(page, "chartsnap-trend");
    await page.getByRole("radio", { name: "Moving average" }).check();
    await expect(page.getByRole("slider", { name: "Points in the average" })).toBeVisible();
  });

  test("reads a workbook with several worksheets", async ({ page }) => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Boat", "Crew"], ["Marigold", 4], ["Otter", 7], ["Teapot", 2]]), "Fleet");
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Port", "Visits"], ["Hull", 31], ["Whitby", 12], ["Leith", 25]]), "Ports");
    await page.goto("/editor/");
    await settle(page);
    await openFile(page, { name: "harbour.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer });
    await expect(chart(page, /Crew by Boat, 3 rows/)).toBeVisible();
    // Words that came with the sample do not stay with somebody else's numbers.
    await expect(chart(page, /Crew by Boat/)).not.toContainText("Drizzle");
    await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue("harbour");
    const worksheet = page.getByLabel("Worksheet", { exact: true });
    await worksheet.selectOption({ label: "Ports" });
    await expect(chart(page, /Visits by Port, 3 rows/)).toBeVisible();
    await page.waitForTimeout(500);
    await shoot(page, "chartsnap-workbook");
    // Opening a file can be undone like everything else, and the menu says which worksheet is on the desk.
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await expect(chart(page, /Crew by Boat/)).toBeVisible();
    await expect(worksheet.locator("option:checked")).toHaveText("Fleet");
    await page.locator(".bar").getByRole("button", { name: "Undo" }).click();
    await expect(chart(page, /Umbrella sales by Month/)).toBeVisible();
  });

  test("explains a file it cannot read, and keeps the chart", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await openFile(page, { name: "broken.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from([0x50, 0x4b, 3, 4, 9, 9, 9, 9, 1, 2, 3]) });
    await expect(page.getByText("broken.xlsx could not be opened")).toBeVisible();
    await shoot(page, "chartsnap-broken-file");
    await expect(chart(page, /Umbrella sales by Month/)).toBeVisible();
    await openFile(page, csv("empty.csv", "\n\n"));
    await expect(page.getByText("empty.csv could not be opened")).toBeVisible();
  });

  test("takes cells from the clipboard, on the page and in the dialog", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await pasteTable(page, "Bird\tSeen\nWren\t12\nHeron\t3\nRobin\t27");
    await expect(chart(page, /Seen by Bird, 3 rows/)).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Chart name" })).toHaveValue("Untitled chart");
    await page.locator(".data").getByRole("button", { name: "Paste data" }).click();
    const dialog = page.getByRole("dialog", { name: "Paste data" });
    const field = dialog.getByRole("textbox");
    await expect(field).toBeFocused();
    await field.fill("Ort;Umsatz\nOslo;1.250,50\nBergen;980,25");
    await expect(dialog.locator("#paste-said")).toHaveText("Read as 2 rows × 2 columns.");
    // What will arrive, read the way the table reads it.
    await expect(dialog.getByRole("columnheader", { name: "Umsatz Number" })).toBeVisible();
    await expect(dialog.getByRole("row", { name: "Oslo 1,250.50" })).toBeVisible();
    await shoot(page, "chartsnap-paste");
    await dialog.getByRole("button", { name: "Use this data" }).click();
    await expect(chart(page, /Umsatz by Ort, 2 rows. Highest: Oslo: 1.250,50/)).toBeVisible();
  });

  test("holds five thousand rows without holding up the page", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    const start = Date.UTC(2010, 0, 1);
    const rows = Array.from({ length: 5200 }, (_, i) => `${new Date(start + i * 86_400_000).toISOString().slice(0, 10)},${(Math.sin(i / 90) * 40 + 100 + (i % 7)).toFixed(1)}`);
    await openFile(page, csv("days.csv", ["Day,Visitors", ...rows].join("\n")));
    await expect(chart(page, /^Line chart.*Visitors by Day, 5,000 rows/)).toBeVisible();
    await expect(page.getByText("Only the first 5,000 rows are used. The table has 5,200 rows.")).toBeVisible();
    // Only the rows in sight are on the page.
    expect(await grid(page).locator("tbody tr").count()).toBeLessThan(80);
    await shoot(page, "chartsnap-long");
    for (const kind of ["Scatter", "Histogram", "Area"]) {
      await page.getByRole("radiogroup", { name: "Kind of chart" }).getByRole("radio", { name: new RegExp(`^${kind}`) }).check();
      await expect(chart(page, new RegExp(`^${kind}`))).toBeVisible();
    }
    const first = page.getByRole("textbox", { name: "Row 1, column B" });
    await first.fill("900");
    await expect(chart(page, /Highest: 1 Jan 2010: 900/)).toBeVisible();
    await grid(page).evaluate((box) => box.scrollTo({ top: box.scrollHeight }));
    await expect(page.getByRole("textbox", { name: "Row 5000, column B" })).toBeVisible();
  });

  test("starts empty, and grows from what is typed", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await page.getByRole("button", { name: "New chart" }).click();
    await expect(page.getByRole("heading", { name: "Start with a table" })).toBeVisible();
    await shoot(page, "chartsnap-empty");
    const cells = [["Pie", "Sold"], ["Apple", "12"], ["Cherry", "19"], ["Lemon", "7"]];
    for (const [row, line] of cells.entries()) {
      await page.getByRole("textbox", { name: row === 0 ? "Name of column A" : `Row ${row}, column A` }).click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type(line[0]);
      await page.keyboard.press("ArrowRight");
      await page.keyboard.type(line[1]);
    }
    await expect(chart(page, /Sold by Pie, 3 rows. Highest: Cherry: 19/)).toBeVisible();
  });

  test("keeps charts in this browser and gives a deleted one back", async ({ page }) => {
    await page.goto("/editor/?sample=channels");
    await settle(page);
    await page.locator(".bar").getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator(".bar").getByText("Saved in this browser")).toBeVisible();
    await page.getByRole("textbox", { name: "Chart name" }).fill("Where they came from");
    await expect(page.locator(".bar").getByText("Draft kept in this browser")).toBeVisible();
    await page.keyboard.press("ControlOrMeta+S");
    await expect(page.locator(".bar").getByText("Saved in this browser")).toBeVisible();
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await page.getByRole("button", { name: "Saved charts (1)" }).click();
    const dialog = page.getByRole("dialog", { name: "Saved charts" });
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await shoot(page, "chartsnap-saved");
    await dialog.getByRole("button", { name: "Delete Where they came from" }).click();
    await expect(dialog.getByText("No saved charts yet.")).toBeVisible();
    await dialog.getByRole("button", { name: "Undo" }).click();
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await dialog.getByRole("button", { name: /^Where they came from/ }).click();
    await expect(chart(page, /“Search brings in four of every ten sign-ups”/)).toBeVisible();
  });

  test("puts on a house style, keeps an own one and passes it on as a file", async ({ page }) => {
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("tab", { name: "Look" }).click();
    const styles = page.locator(".styles");
    await styles.getByRole("button").nth(1).click();
    await expect(styles.getByRole("button").nth(1)).toHaveAttribute("aria-pressed", "true");
    await shoot(page, "chartsnap-look");
    await page.getByRole("textbox", { name: "Save this look as" }).fill("Harbour news");
    await page.getByRole("tabpanel").getByRole("button", { name: "Save", exact: true }).click();
    await expect(styles.getByRole("button", { name: "Harbour news", exact: true })).toBeVisible();
    await styles.getByRole("button", { name: "Options for Harbour news" }).click();
    const file = await savedFile(page, () => page.getByRole("button", { name: "Export", exact: true }).click());
    expect(file.name).toBe("Harbour news.json");
    expect(JSON.parse(file.bytes.toString("utf8")).styles[0].name).toBe("Harbour news");
    await page.getByLabel("Import a style").last().setInputFiles({ name: "not-a-style.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await expect(page.getByText("There is no house style in that file.")).toBeVisible();
    await page.getByLabel("Import a style").last().setInputFiles({ name: file.name, mimeType: "application/json", buffer: file.bytes });
    await expect(styles.getByRole("button", { name: "Harbour news", exact: true })).toHaveCount(2);
  });

  test("makes an embed code that needs nothing from outside", async ({ page, context }) => {
    await page.goto("/editor/");
    await settle(page);
    await page.getByRole("button", { name: "All formats" }).click();
    await page.getByRole("button", { name: "Embed code (HTML)" }).click();
    const dialog = page.getByRole("dialog", { name: "Embed this chart" });
    await expect(dialog.getByRole("textbox")).toHaveValue(/<svg/);
    await expect(dialog.getByRole("button", { name: "Copy code" })).toBeEnabled();
    await page.waitForTimeout(300);
    await shoot(page, "chartsnap-embed");
    const file = await savedFile(page, () => dialog.getByRole("button", { name: "Download .html" }).click());
    const text = file.bytes.toString("utf8");
    expect(text).not.toMatch(/(?:src|href)="https?:/);
    const other = await context.newPage();
    const problems = watch(other);
    await other.setContent(text);
    await expect(other.locator("svg").first()).toBeVisible();
    expect(await other.evaluate(() => document.querySelector("svg")?.getBoundingClientRect().width ?? 0)).toBeGreaterThan(300);
    expect(problems).toEqual([]);
  });

  test("prints the chart by itself, or its table", async ({ page }) => {
    /** Which way round each page of a printed document lies. */
    const pages = async (name: string) => {
      const pdf = await page.pdf({ preferCSSPageSize: true, path: `e2e/.shots/chartsnap-print-${name}.pdf` });
      return [...pdf.toString("latin1").matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/g)].map(([, width, height]) => (Number(width) > Number(height) ? "wide" : "tall"));
    };
    await page.emulateMedia({ colorScheme: "dark", media: "print" });
    await page.goto("/editor/");
    await settle(page);
    await shoot(page, "chartsnap-print-chart");
    const sheet = await page.locator(".paper .chart").boundingBox();
    expect(Math.round(((sheet?.width ?? 0) / (sheet?.height ?? 1)) * 9), "the chart keeps its shape").toBe(16);
    expect(sheet?.height, "and fills the page").toBeGreaterThan(690);
    for (const part of [".top", ".bar", ".kinds-rail", ".data", ".inspector", ".stage-foot", ".dim"]) await expect(page.locator(part).first(), part).toBeHidden();
    // A PDF is called like its chart, and the page gets its own name back.
    const names = await page.evaluate(() =>
      ["beforeprint", "afterprint"].map((moment) => {
        window.dispatchEvent(new Event(moment));
        return document.title;
      }),
    );
    expect(names[0]).toBe("Umbrella sales");
    expect(names[1]).toContain("ChartSnap");
    await page.emulateMedia({ colorScheme: "dark", media: null });
    expect(await pages("wide")).toEqual(["wide"]);
    await page.getByLabel("Size", { exact: true }).selectOption({ label: "Phone story" });
    await expect(page.locator(".dim").getByRole("spinbutton", { name: "Height in pixels" })).toHaveValue("1920");
    expect(await pages("tall")).toEqual(["tall"]);
    await page.getByRole("radio", { name: "Data table" }).check();
    await expect(page.getByRole("region", { name: "Data table" })).toBeVisible();
    expect(await pages("table")).toEqual(["tall"]);
    await page.emulateMedia({ colorScheme: "dark", media: "print" });
    await expect(page.locator(".table-view td").first()).toHaveCSS("color", "rgb(15, 34, 51)");
    await shoot(page, "chartsnap-print-table");
  });

  test("changes the paper by its sides, its edge and its presets", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/editor/");
    await settle(page);
    const wide = page.locator(".dim").getByRole("spinbutton", { name: "Width in pixels" });
    await expect(wide).toHaveValue("1280");
    // A side out of bounds is put right, and the limits are named.
    await wide.fill("24");
    await wide.press("Enter");
    await expect(wide).toHaveValue("200");
    await expect(page.getByText("This side can be 200 to 4,000 pixels long.")).toBeVisible();
    await wide.fill("900");
    await wide.press("Enter");
    const png = await savedFile(page, () => page.getByRole("button", { name: "Download PNG" }).click());
    expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([1800, 1440]);
    await page.getByLabel("Size", { exact: true }).selectOption({ index: 0 });
    await expect(wide).not.toHaveValue("900");
    const before = Number(await wide.inputValue());
    const edge = await page.locator('.edge[data-side="right"]').boundingBox();
    if (!edge) throw new Error("the paper has no right edge");
    await page.mouse.move(edge.x + 9, edge.y + edge.height / 2);
    await page.mouse.down();
    await page.mouse.move(edge.x - 60, edge.y + edge.height / 2, { steps: 6 });
    await page.mouse.up();
    expect(Number(await wide.inputValue())).toBeLessThan(before);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("makes a chart from start to finish", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page);
    const dock = page.getByRole("navigation", { name: "Parts of the desk" });
    const download = page.getByRole("button", { name: "Download PNG" });
    await expect(download).toBeInViewport();
    // The whole chart is small on a phone. One button shows it as large as it will be, and scrolls it.
    const paper = page.locator(".bench .paper");
    const whole = (await paper.boundingBox())?.width ?? 0;
    expect(whole).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Show the chart larger" }).tap();
    await expect.poll(async () => (await paper.boundingBox())?.width).toBe(1280);
    expect(await overflow(page)).toEqual([]);
    await expect(download).toBeInViewport();
    await shoot(page, "chartsnap-phone-large");
    await page.getByRole("button", { name: "Show the whole chart" }).tap();
    await expect.poll(async () => (await paper.boundingBox())?.width).toBe(whole);
    await dock.getByRole("button", { name: "Kind" }).tap();
    await shoot(page, "chartsnap-phone-kind");
    await page.getByRole("radio", { name: /^Line/ }).tap();
    await expect(chart(page, /^Line chart/)).toBeInViewport();
    await dock.getByRole("button", { name: "Data" }).tap();
    const cell = page.getByRole("textbox", { name: "Row 2, column B" });
    await cell.scrollIntoViewIfNeeded();
    await cell.fill("140");
    await expect(chart(page, /Highest: Feb: 140/)).toBeInViewport();
    await page.waitForTimeout(500);
    await shoot(page, "chartsnap-phone-data");
    for (const name of ["Chart", "Look", "Notes", "Headline"]) {
      await dock.getByRole("button", { name, exact: true }).tap();
      await expect(page.getByRole("tabpanel")).toBeVisible();
      await expect(download).toBeInViewport();
      expect(await overflow(page)).toEqual([]);
      await shoot(page, `chartsnap-phone-${name.toLowerCase()}`);
    }
    const png = await savedFile(page, () => download.tap());
    expect(png.bytes.subarray(1, 4).toString()).toBe("PNG");
    expect(problems).toEqual([]);
  });

  test("keeps the words at the bottom whole on the smallest one, in languages with longer words", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const lang of ["de", "fr", "ru"]) {
      await page.goto(`/editor/?lang=${lang}`);
      await settle(page);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      const torn = await page.locator(".dock button").evaluateAll((buttons) =>
        buttons.flatMap((button) => {
          const range = document.createRange();
          range.selectNodeContents(button);
          const words = (button.textContent ?? "").trim();
          const lines = new Set([...range.getClientRects()].filter((box) => box.height < 18).map((box) => Math.round(box.top)));
          return lines.size > words.split(/\s+/).length || button.scrollWidth > button.clientWidth ? [words] : [];
        }),
      );
      expect(torn, lang).toEqual([]);
      expect(await overflow(page)).toEqual([]);
    }
  });
});

// Closer than the pictures of whole pages: each part of the front page as a visitor sees it.
test("the parts of the front page, one by one", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await page.goto("/");
  await settle(page);
  for (const part of ["corrections", "daily", "ads", "readings", "sizes"]) {
    await page.locator(`.${part}`).first().evaluate((element) => window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - 24, behavior: "instant" }));
    await page.waitForTimeout(700);
    await shoot(page, `chartsnap-part-${part}`);
  }
});

test("a page that does not exist leads back to the desk", async ({ page }) => {
  await page.setViewportSize(sizes.desktop);
  await page.goto("/nowhere/");
  await settle(page);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await shoot(page, "chartsnap-404");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize(sizes.phone);
  await settle(page);
  expect(await overflow(page)).toEqual([]);
  await shoot(page, "chartsnap-404-phone");
  await page.locator("main").getByRole("link").first().click();
  await expect(page).not.toHaveURL(/nowhere/);
});

// Longer words and the other direction. Nothing may run out of the window or lie on top of something else.
for (const lang of ["de", "ar"]) {
  test(`holds the words of another language: ${lang}`, async ({ page }) => {
    for (const size of ["desktop", "phone"] as const) {
      await page.setViewportSize(sizes[size]);
      for (const [at, address] of [["home", "/"], ["editor", "/editor/"]]) {
        await page.goto(`${address}?lang=${lang}`);
        await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
        await settle(page, 700);
        expect(await overflow(page), `${at} ${size}`).toEqual([]);
        if (at === "home" && size === "phone") {
          // The bars run from left to right in every language, so the numbers under them do too.
          const places = await page.locator(".ledger input").evaluateAll((cells) => cells.map((cell) => Math.round(cell.getBoundingClientRect().left)));
          expect(places).toHaveLength(8);
          expect(places).toEqual([...places].sort((a, b) => a - b));
        }
        await shoot(page, `chartsnap-${lang}-${size}-${at}`);
      }
    }
  });
}

// Between the sizes that every app is photographed at.
for (const [name, viewport] of Object.entries({ small: { width: 360, height: 740 }, portrait: { width: 768, height: 1024 }, laptop: { width: 1024, height: 768 }, large: { width: 1920, height: 1080 } })) {
  test(`fits a window ${viewport.width} pixels wide`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const [at, address] of [["home", "/"], ["editor", "/editor/"]]) {
      await page.goto(address);
      await settle(page);
      expect(await overflow(page)).toEqual([]);
      await shoot(page, `chartsnap-${name}-${at}`);
    }
  });
}
