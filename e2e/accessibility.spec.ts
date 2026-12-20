import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// WCAG 2.2 AA, checked with axe on the page and on each control's open popup.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoViolations(page: Page, { skip = [] as string[] } = {}) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).disableRules(skip).analyze();
  // Listed by rule and element, so a failure says what to fix.
  expect(violations.map((v) => ({ rule: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")) }))).toEqual([]);
}

test("the page meets WCAG 2.2 AA", async ({ page }) => {
  await page.goto("/");
  await expectNoViolations(page);
});

test("the stop-by-stop chart meets WCAG 2.2 AA in both measures", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "What the stop-by-stop chart shows" }).click();
  await page.getByRole("option", { name: "Time between stops" }).click();
  await expect(page.getByRole("heading", { name: "Time between each stop" })).toBeVisible();
  await expectNoViolations(page);
});

test("the line picker meets WCAG 2.2 AA while open", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Line" }).click();
  const listbox = page.getByRole("listbox");
  await expect(listbox).toBeVisible();
  // While open, the picker (Radix Select) is modal: it hides the rest of the page from assistive
  // technology and keeps focus in the list. axe flags the hidden page for still holding focusable
  // controls ("aria-hidden-focus"), so check here that focus really can't reach them instead.
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(await listbox.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await expectNoViolations(page, { skip: ["aria-hidden-focus"] });
});

test("the day picker meets WCAG 2.2 AA while open", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /change the day/ }).click();
  await expect(page.getByRole("grid")).toBeVisible();
  await expectNoViolations(page);
});

test("every control can be reached and used from the keyboard", async ({ page }) => {
  await page.goto("/");
  const controls = [
    page.getByRole("combobox", { name: "Line" }),
    page.getByRole("button", { name: /reverse to show/ }),
    page.getByRole("button", { name: /change the day/ }),
    page.getByRole("combobox", { name: "What the stop-by-stop chart shows" }),
  ];
  for (const control of controls) {
    // Tab until the control has focus; there are only a few stops before each one.
    for (let i = 0; i < 10 && !(await control.evaluate((el) => el === document.activeElement)); i++) {
      await page.keyboard.press("Tab");
    }
    await expect(control).toBeFocused();
    // A visible focus indicator: an outline or a ring (box-shadow).
    const indicated = await control.evaluate((el) => {
      const style = getComputedStyle(el);
      return (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none";
    });
    expect(indicated, "focused control shows a focus indicator").toBe(true);
  }

  // The chart's measure can be changed with the keyboard alone.
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Time between each stop" })).toBeVisible();
});
