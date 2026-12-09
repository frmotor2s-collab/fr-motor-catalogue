
import type { Browser, BrowserContext, Page, Response } from "playwright-core"

import { PASSWORD } from "../helpers/fixtures"

// playwright-core is pinned to the version whose Chromium is installed (see docs/TESTING.md).
export { chromium } from "playwright-core"

export const PORT = 3100
export const BASE = `http://127.0.0.1:${PORT}`

/**
 * Every textual rendering of the confidential test values (price RM12,345.67 =
 * 1234567 sen, rate 7.1234 %, factor 0.03456789) that must never reach a
 * browser. Matched as whole numbers so "0123456789"-style strings in bundled
 * libraries are not false positives.
 */
const FORBIDDEN: [string, RegExp][] = [
  ["price (sen)", /(?<![\d.])1234567(?![\d])/],
  ["price (RM)", /(?<![\d])12[,\s]?345\.67(?![\d])/],
  ["price (RM, no decimals)", /(?<![\d.])12[,\s]?345(?:\.0+)?(?![\d.,])/],
  ["rate", /(?<![\d])7\.1234(?![\d])/],
  ["factor", /0?\.03456789/],
]

export function findLeaks(text: string): string[] {
  return FORBIDDEN.filter(([, re]) => re.test(text)).map(([name, re]) => `${name}: …${text.slice(Math.max(0, text.search(re) - 40), text.search(re) + 20)}…`)
}

/** Records the body of every response the page receives (HTML, JS, RSC, JSON…). */
export function recordResponses(page: Page) {
  const bodies: { url: string; body: string }[] = []
  const pending: Promise<void>[] = []
  page.on("response", (r: Response) => {
    pending.push(r.text().then((body: string) => { bodies.push({ url: r.url(), body }) }, () => undefined))
  })
  return {
    bodies,
    // Some responses (e.g. aborted prefetches) never finish; don't wait forever.
    async settle() { await Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, 5000))]) },
  }
}

export async function login(browser: Browser, email: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ baseURL: BASE })
  const page = await ctx.newPage()
  await page.goto("/admin/login")
  await page.getByLabel("Emel").fill(email)
  await page.getByLabel("Kata laluan").fill(PASSWORD)
  await page.getByRole("button", { name: "Log masuk" }).click()
  await page.waitForURL((u: URL) => u.pathname === "/admin")
  return { ctx, page }
}

export async function noHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
}
