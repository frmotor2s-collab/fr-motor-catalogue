import { describe, expect, it } from "vitest"

import { filterCatalogue, filterOptions, GRID_BOOT_SCRIPT, isGridMode, matchesQuery, normalise } from "@/lib/catalogue-filter"

const m = (brand: string, model: string, category = "", promo = false) => ({ brand, model, category, promotions: promo ? [{}] : [] }) as never
const items = [m("Yamaha", "Y16ZR", "Kapcai", true), m("Honda", "RS-X 150", "Kapcai"), m("Honda", "Vario 160", "Skuter"), m("Modenas", "Kriss 110", "Kapcai")]
const names = (xs: { model: string }[]) => xs.map((x) => x.model)

describe("catalogue search", () => {
  it("matches model, brand, brand + model and category, in any case and order", () => {
    expect(names(filterCatalogue(items, { q: "vario" }))).toEqual(["Vario 160"])
    expect(names(filterCatalogue(items, { q: "HONDA" }))).toEqual(["RS-X 150", "Vario 160"])
    expect(names(filterCatalogue(items, { q: "honda vario" }))).toEqual(["Vario 160"])
    expect(names(filterCatalogue(items, { q: "160 honda" }))).toEqual(["Vario 160"])
    expect(names(filterCatalogue(items, { q: "skuter" }))).toEqual(["Vario 160"])
  })
  it("tolerates spacing and hyphens (rsx, rs x, yamahay16)", () => {
    expect(names(filterCatalogue(items, { q: "rsx" }))).toEqual(["RS-X 150"])
    expect(names(filterCatalogue(items, { q: "  rs-x   " }))).toEqual(["RS-X 150"])
    expect(matchesQuery(items[0], "yamahay16")).toBe(true)
    expect(normalise("  Café  RS ")).toBe("cafe rs")
  })
  it("empty search shows everything; no match shows nothing", () => {
    expect(filterCatalogue(items, { q: "" })).toHaveLength(4)
    expect(filterCatalogue(items, { q: "zzz" })).toHaveLength(0)
  })
  it("combines with brand, category and promo filters", () => {
    expect(names(filterCatalogue(items, { q: "1", brand: "honda", category: "Kapcai" }))).toEqual(["RS-X 150"])
    expect(names(filterCatalogue(items, { promo: true }))).toEqual(["Y16ZR"])
  })
  it("never re-orders: the admin's catalogue order is kept", () => {
    const reversed = [...items].reverse()
    expect(names(filterCatalogue(reversed, { category: "Kapcai" }))).toEqual(["Kriss 110", "RS-X 150", "Y16ZR"])
  })
  it("brand and category options are unique and sorted", () => {
    expect(filterOptions(items)).toEqual({ brands: ["Honda", "Modenas", "Yamaha"], categories: ["Kapcai", "Skuter"] })
  })
})

describe("grid view preference", () => {
  it("accepts only 1, 2 or 4", () => {
    expect(["1", "2", "4"].every(isGridMode)).toBe(true)
    expect(["3", "", null, 4, "<script>"].some(isGridMode)).toBe(false)
  })
  it("boot script only applies a valid saved value", () => {
    const run = (saved: string | null) => {
      const attrs: Record<string, string> = {}
      const s = { parentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v } } }
      new Function("localStorage", "document", GRID_BOOT_SCRIPT)({ getItem: () => saved }, { currentScript: s })
      return attrs["data-grid"]
    }
    expect(run("4")).toBe("4")
    expect(run("1")).toBe("1")
    expect(run("9")).toBeUndefined()
    expect(run(null)).toBeUndefined()
  })
})
