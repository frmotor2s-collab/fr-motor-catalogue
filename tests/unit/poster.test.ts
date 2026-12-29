import { describe, expect, it } from "vitest"

import { displayPhone, giftLines, posterDocuments, posterFacts, posterFileName, posterPlans, tenureLabel, togglePhoto, type PosterQuote } from "@/lib/poster/content"
import { jpegToA5Pdf } from "@/lib/poster/pdf"

const gifts = { A: ["Topi"], B: ["Topi", "Kunci"], C: ["1", "2", "3", "4", "5", "6"] }
const quotes: PosterQuote[] = [
  { pkg: "A", provider: "jcl", months: 60, monthlySen: 26_500 },
  { pkg: "A", provider: "jcl", months: 48, monthlySen: 31_050 },
  { pkg: "A", provider: "other", months: 60, monthlySen: 27_900 },
  { pkg: "B", provider: "jcl", months: 60, monthlySen: 27_300 },
  { pkg: "C", provider: "jcl", months: 36, monthlySen: 40_000 },
]

describe("poster plans side by side", () => {
  it("packages: one card per package with its own gifts; missing durations are marked", () => {
    const r = posterPlans(quotes, { mode: "packages", provider: "jcl" }, [48, 60], gifts)
    expect(r.plans.map((p) => p.title)).toEqual(["Pelan A", "Pelan B"]) // C offers neither duration
    expect(r.plans[0].tenures).toEqual([{ label: "5 Tahun", amount: "265" }, { label: "4 Tahun", amount: "310.50" }])
    expect(r.plans[1].tenures[1].amount).toBeNull()
    expect(r.plans.map((p) => p.cheapest)).toEqual([true, false])
    expect(r.plans[1].gifts).toEqual(["Topi", "Kunci"])
    expect(r.lowestSen).toBe(26_500)
    expect(r.sharedGifts).toEqual([])
  })
  it("providers: the package's gifts are shared", () => {
    const r = posterPlans(quotes, { mode: "providers", pkg: "A" }, [60], gifts)
    expect(r.plans.map((p) => p.title)).toEqual(["JCL Credit", "Lain-lain"])
    expect(r.plans.every((p) => p.gifts.length === 0)).toBe(true)
    expect(r.sharedGifts).toEqual(["Topi"])
  })
  it("a single plan is never called the cheapest; no plan gives no figure", () => {
    expect(posterPlans(quotes, { mode: "single", pkg: "A", provider: "jcl" }, [60], gifts).plans[0].cheapest).toBe(false)
    expect(posterPlans(quotes, { mode: "single", pkg: "C", provider: "other" }, [60], gifts)).toEqual({ plans: [], sharedGifts: [], lowestSen: null })
  })
})

describe("loan documents follow the providers on the poster", () => {
  const items = (l: Parameters<typeof posterDocuments>[0]) => posterDocuments(l).map((d) => [...d.items, d.note])
  it("company statement: 6 months for JCL, 3 for Lain-lain; personal: always 3", () => {
    expect(items({ mode: "packages", provider: "jcl" })).toEqual([
      ["IC", "Slip gaji 1 bulan", "Penyata bank 1 bulan", "Akaun gaji"],
      ["IC", "Slip gaji 1 bulan", undefined],
      ["IC", "SSM 3 muka surat", "Penyata bank syarikat 6 bulan", "Penyata bank personal 3 bulan", undefined],
    ])
    const other = items({ mode: "single", pkg: "A", provider: "other" })
    expect(other[0][3]).toBe("Akaun gaji. Pilihan (optional)")
    expect(other[2].slice(2, 4)).toEqual(["Penyata bank syarikat 3 bulan", "Penyata bank personal 3 bulan"])
  })
  it("side by side: says which part is for JCL only", () => {
    const both = items({ mode: "providers", pkg: "A" })
    expect(both[0][3]).toBe("Akaun gaji. Pilihan bagi Lain-lain")
    expect(both[2][2]).toBe("Penyata bank syarikat 3 bulan (JCL: 6 bulan)")
  })
})

describe("motorcycle photos", () => {
  it("keeps one to three, in the order chosen", () => {
    expect(togglePhoto(["a"], "a")).toEqual(["a"])
    expect(togglePhoto(["b"], "a")).toEqual(["b", "a"])
    expect(togglePhoto(["a", "b", "c"], "d")).toEqual(["a", "b", "c"])
    expect(togglePhoto(["a", "b", "c"], "b")).toEqual(["a", "c"])
  })
})

describe("poster text", () => {
  it("price tiles: rebate only when there is one, and never a rate or loan amount", () => {
    const f = posterFacts({ cash: { priceSen: 979_900, discountSen: 30_000, finalSen: 949_900 }, insurance: { minSen: 35_000, maxSen: 50_000 }, depositSen: 0 })
    expect(f.map((x) => `${x.label}: ${x.value}`)).toEqual([
      "Harga asal: RM9,799", "Rebate: RM300", "Harga tunai: RM9,499", "Insurans (anggaran): RM350 – 500", "Deposit loan: RM0",
    ])
    expect(posterFacts({ cash: { priceSen: 711_200, discountSen: 0, finalSen: 711_200 }, insurance: null, depositSen: 0 }).map((x) => x.label)).toEqual(["Harga tunai", "Deposit loan"])
  })
  it("labels, gift overflow, phone and file name", () => {
    expect([tenureLabel(60), tenureLabel(18)]).toEqual(["5 Tahun", "18 Bulan"])
    expect(giftLines(gifts.C, 5)).toEqual(["1", "2", "3", "4", "+ 2 hadiah lagi"])
    expect(displayPhone("60", "169219498")).toBe("016 921 9498")
    expect(displayPhone("60", "1112345678")).toBe("011 1234 5678")
    expect(displayPhone("65", "81234567")).toBe("+65 81234567")
    expect(posterFileName("YAMAHA Y15ZR (SE)")).toBe("poster-yamaha-y15zr-se")
  })
})

describe("A5 PDF", () => {
  it("has an A5 page and a cross-reference table that points at every object", () => {
    const pdf = jpegToA5Pdf(new Uint8Array([0xff, 0xd8, 0x80, 0xff, 0xd9]), 10, 14)
    const text = new TextDecoder("latin1").decode(pdf)
    expect(text).toContain("/MediaBox [0 0 419.53 595.28]")
    const xref = Number(/startxref\n(\d+)/.exec(text)![1])
    expect(text.slice(xref, xref + 4)).toBe("xref")
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]))
    expect(offsets).toHaveLength(5)
    offsets.forEach((o, i) => expect(text.slice(o, o + 7)).toBe(`${i + 1} 0 obj`))
  })
})
