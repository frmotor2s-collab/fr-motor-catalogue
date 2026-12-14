import { describe, expect, it } from "vitest"

import {
  addOneYear, daysLeftText, groupItems, vehicleExpiry, dueItems, formatIC, formatPhoneMY, maskIC, normalizeIC, normalizePhoneMY, normalizePlate, reminderDetails, reminderMessage,
} from "@/lib/customers"

describe("phone numbers (Malaysia)", () => {
  it("accepts the usual ways of writing a number and stores international digits", () => {
    for (const s of ["012-345 6789", "0123456789", "+60 12-345 6789", "60123456789", "123456789"]) expect(normalizePhoneMY(s)).toBe("60123456789")
    expect(normalizePhoneMY("011-2345 6789")).toBe("601123456789")
  })
  it("rejects nonsense", () => {
    expect(normalizePhoneMY("")).toBeNull()
    expect(normalizePhoneMY("12345")).toBeNull()
    expect(normalizePhoneMY("0123456789012345")).toBeNull()
  })
  it("displays nicely", () => {
    expect(formatPhoneMY("60123456789")).toBe("012-345 6789")
    expect(formatPhoneMY("601123456789")).toBe("011-234 56789")
  })
})

describe("plate numbers", () => {
  it("upper-cases and spaces letter/number groups", () => {
    expect(normalizePlate(" wxy1234 ")).toBe("WXY 1234")
    expect(normalizePlate("w 1234a")).toBe("W 1234 A")
    expect(normalizePlate("VCA-1234")).toBe("VCA 1234")
    expect(normalizePlate("putrajaya 8")).toBe("PUTRAJAYA 8")
    expect(normalizePlate("!!")).toBe("")
  })
})

describe("reminders", () => {
  const today = "2026-12-13"
  const base = { insurance_expiry: null, roadtax_expiry: null, insurance_reminded_for: null, roadtax_reminded_for: null }

  it("lists what expires within the window (14 days by default), including today and past dates", () => {
    expect(dueItems({ ...base, insurance_expiry: "2026-12-27" }, today, 14)).toEqual([{ kind: "insurance", expiry: "2026-12-27", daysLeft: 14, reminded: false }])
    expect(dueItems({ ...base, insurance_expiry: "2026-12-28" }, today, 14)).toEqual([])
    expect(dueItems({ ...base, roadtax_expiry: "2026-12-13" }, today, 14)[0].daysLeft).toBe(0)
    expect(dueItems({ ...base, roadtax_expiry: "2026-12-01" }, today, 14)[0]).toMatchObject({ daysLeft: -12, reminded: false })
  })

  it("marks an item reminded only for the expiry date it was sent for; renewal makes it due again next year", () => {
    const sent = { ...base, insurance_expiry: "2026-12-20", insurance_reminded_for: "2026-12-20" }
    expect(dueItems(sent, today, 14)[0].reminded).toBe(true)
    const renewed = { ...sent, insurance_expiry: addOneYear("2026-12-20") }
    expect(dueItems(renewed, today, 14)).toEqual([])
    expect(dueItems(renewed, "2027-12-10", 14)[0]).toMatchObject({ expiry: "2027-12-20", reminded: false })
  })

  it("stops listing a reminded item 30 days after expiry; an un-reminded one stays until handled", () => {
    expect(dueItems({ ...base, roadtax_expiry: "2026-11-01", roadtax_reminded_for: "2026-11-01" }, today, 14)).toEqual([])
    expect(dueItems({ ...base, roadtax_expiry: "2026-11-01" }, today, 14)).toHaveLength(1)
  })

  it("writes a clear message with name, plate and dates (no address, no prices)", () => {
    const both = dueItems({ ...base, insurance_expiry: "2026-12-20", roadtax_expiry: "2026-12-20" }, today, 14)
    expect(reminderDetails(both)).toBe("insurans dan roadtax akan tamat pada 20 Dis 2026")
    const split = dueItems({ ...base, insurance_expiry: "2026-12-20", roadtax_expiry: "2026-12-10" }, today, 14)
    expect(reminderDetails(split)).toBe("insurans akan tamat pada 20 Dis 2026 dan roadtax telah tamat pada 10 Dis 2026")
    const msg = reminderMessage("Salam {nama}, {butiran} untuk motosikal {plat}. Tarikh: {tarikh}", { customer_name: "Ali", plate_no: "WXY 1234" }, split)
    expect(msg).toBe("Salam Ali, insurans akan tamat pada 20 Dis 2026 dan roadtax telah tamat pada 10 Dis 2026 untuk motosikal WXY 1234. Tarikh: 10 Dis 2026")
  })

  it("handles leap days and wording", () => {
    expect(addOneYear("2028-02-29")).toBe("2029-02-28")
    expect(addOneYear("2026-12-20")).toBe("2027-12-20")
    expect(daysLeftText(0)).toBe("tamat hari ini")
    expect(daysLeftText(-3)).toBe("tamat 3 hari lalu")
    expect(daysLeftText(5)).toBe("5 hari lagi")
  })
})

describe("IC / passport number", () => {
  it("normalises MyKad and passport numbers", () => {
    expect(normalizeIC("900101-14-1234")).toBe("900101141234")
    expect(normalizeIC(" 900101 14 1234 ")).toBe("900101141234")
    expect(normalizeIC("a1234567")).toBe("A1234567")
    expect(normalizeIC("")).toBe("")
    expect(normalizeIC("   ")).toBe("")
  })
  it("rejects likely typos and junk", () => {
    expect(normalizeIC("900101-14-123")).toBeNull() // 11 digits
    expect(normalizeIC("900101-14-12345")).toBeNull() // 13 digits
    expect(normalizeIC("A12")).toBeNull()
    expect(normalizeIC("A1234/567")).toBeNull()
  })
  it("formats and masks for display", () => {
    expect(formatIC("900101141234")).toBe("900101-14-1234")
    expect(formatIC("A1234567")).toBe("A1234567")
    expect(maskIC("900101141234")).toBe("••••••-••-1234")
    expect(maskIC("A1234567")).toBe("••••4567")
  })
})

describe("one date for insurance and road tax", () => {
  it("uses the earliest stored date", () => {
    expect(vehicleExpiry({ insurance_expiry: "2027-03-01", roadtax_expiry: "2027-02-01" })).toBe("2027-02-01")
    expect(vehicleExpiry({ insurance_expiry: null, roadtax_expiry: "2027-02-01" })).toBe("2027-02-01")
    expect(vehicleExpiry({ insurance_expiry: null, roadtax_expiry: null })).toBeNull()
  })
  it("shows one line when both share the date", () => {
    const d = { expiry: "2027-01-01", daysLeft: 5, reminded: false }
    expect(groupItems([{ kind: "insurance", ...d }, { kind: "roadtax", ...d }])).toEqual([{ label: "Insurans & roadtax", expiry: "2027-01-01", daysLeft: 5 }])
    expect(groupItems([{ kind: "roadtax", ...d }])).toEqual([{ label: "Roadtax", expiry: "2027-01-01", daysLeft: 5 }])
  })
})
