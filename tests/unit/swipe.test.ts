import { describe, expect, it } from "vitest"

import { navFilters } from "@/components/public/model-swipe"
import { FLICK_PX, lockAxis, MIN_PX, resist, stepIndex, swipeDirection } from "@/lib/swipe"

describe("gesture classification", () => {
  it("waits until the finger has moved a little before deciding", () => {
    expect(lockAxis(5, 3)).toBeNull()
    expect(lockAxis(20, 4)).toBe("x")
    expect(lockAxis(4, 20)).toBe("y")
    expect(lockAxis(15, 14)).toBe("y") // diagonal = scrolling, not a swipe
  })
  it("left = next, right = previous; short, slow or diagonal moves do nothing", () => {
    expect(swipeDirection(-MIN_PX - 1, 5, 600)).toBe(1)
    expect(swipeDirection(MIN_PX + 1, -5, 600)).toBe(-1)
    expect(swipeDirection(-(MIN_PX - 10), 0, 600)).toBe(0) // too short and slow
    expect(swipeDirection(-(FLICK_PX + 2), 0, 50)).toBe(1) // quick flick
    expect(swipeDirection(-(FLICK_PX - 5), 0, 20)).toBe(0) // flick too short
    expect(swipeDirection(-100, 95, 200)).toBe(0) // not horizontal enough
  })
  it("never wraps past the first or last item", () => {
    expect(stepIndex(0, -1, 5)).toBe(0)
    expect(stepIndex(4, 1, 5)).toBe(4)
    expect(stepIndex(2, 1, 5)).toBe(3)
    expect(stepIndex(0, 1, 1)).toBe(0)
  })
  it("rubber-bands at the ends", () => {
    expect(resist(-300)).toBe(-80)
    expect(resist(30)).toBe(10)
  })
})

describe("model navigation follows the catalogue search", () => {
  it("reads only the known filters, trimmed and capped", () => {
    expect(navFilters("?q=%20honda%20&brand=Honda&promo=1&x=evil")).toEqual({
      filters: { q: "honda", brand: "Honda", category: undefined, promo: true },
      query: "q=honda&brand=Honda&promo=1",
    })
    expect(navFilters("").query).toBe("")
    expect(navFilters(`?q=${"a".repeat(100)}`).filters.q).toHaveLength(60)
  })
})
