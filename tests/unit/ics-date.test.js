import { describe, it, expect } from "vitest"
import { parseIcsDate } from "../../pb_hooks/utils/rooms.js"

const date = (value, params = "") => parseIcsDate({ value, params })

describe("parseIcsDate : date UTC (avec un Z)", () => {
  it("en hiver, ajoute 1 h", () => {
    expect(date("20260115T120000Z")).toEqual({ day: "2026-01-15", hour: "13:00" })
  })

  it("en été, ajoute 2 h", () => {
    expect(date("20260715T120000Z")).toEqual({ day: "2026-07-15", hour: "14:00" })
  })

  it("la conversion peut faire changer de jour", () => {
    expect(date("20261231T233000Z")).toEqual({ day: "2027-01-01", hour: "00:30" })
  })
})

describe("parseIcsDate : date locale (sans Z)", () => {
  it("l'heure n'est pas modifiée", () => {
    expect(date("20260715T080000")).toEqual({ day: "2026-07-15", hour: "08:00" })
  })

  it("l'heure n'est pas modifiée avec un fuseau horaire", () => {
    expect(date("20260715T080000", "TZID=Europe/Paris")).toEqual({ day: "2026-07-15", hour: "08:00" })
  })

  it("VALUE=DATE-TIME n'est pas une journée entière", () => {
    expect(date("20260715T080000", "VALUE=DATE-TIME")).toEqual({ day: "2026-07-15", hour: "08:00" })
  })
})

describe("parseIcsDate : dates ignorées", () => {
  it("journée entière", () => {
    expect(date("20260715", "VALUE=DATE")).toBeNull()
  })

  it("date absente", () => {
    expect(parseIcsDate(undefined)).toBeNull()
  })

  it.each(["", "demain", "20260715", "2026-07-15T08:00:00"])("date invalide : \"%s\"", (value) => {
    expect(date(value)).toBeNull()
  })
})
