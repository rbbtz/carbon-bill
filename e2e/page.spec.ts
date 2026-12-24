import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const title = (page: Page) => page.locator("h1");
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".hint")).toContainText("square feet", { timeout: 15_000 });
});

test("the first view shows a real fine and passes the accessibility check", async ({ page }) => {
  await expect(title(page)).toHaveText("$720,910 a year");
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("a building can be found by keyboard, and its link opens it again", async ({ page }) => {
  const box = page.getByRole("combobox");
  await box.fill("1535 broadway");
  await expect(page.getByRole("option").first()).toContainText("1535 Broadway");
  await box.press("Enter");
  await expect(page.locator(".sky .lede")).toContainText("1535 Broadway");
  await page.reload();
  await expect(page.locator(".sky .lede")).toContainText("1535 Broadway");
});
test("the looser limit of today clears the sample", async ({ page }) => {
  await page.getByRole("button", { name: "2024 to 2029" }).click();
  await expect(title(page)).toHaveText("No carbon fine");
  // The mouse still rests on the chosen button, which once hid its label.
  const r = await new AxeBuilder({ page }).include(".sky").analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});
test("the suggested plan clears the limit", async ({ page }) => {
  await page.getByRole("button", { name: /^Try/ }).click();
  await expect(page.getByRole("heading", { name: "That would do it" })).toBeVisible();
  await expect(title(page)).toHaveText("No carbon fine");
});
test("a pasted list becomes a table and a spreadsheet", async ({ page }) => {
  await page.getByLabel(/Paste addresses/).fill("55 Water Street\n1155 Avenue of the Americas, New York\n1 Nowhere Lane");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.getByText("No report found for 1 Nowhere Lane")).toBeVisible();
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save as a spreadsheet" }).click();
  const csv = readFileSync(await (await wait).path(), "utf8");
  expect(csv.split("\n")).toHaveLength(3);
});
