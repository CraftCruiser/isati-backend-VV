import { describe, it, expect } from "vitest"
import { parisOffsetMinutes, toParis } from "../../pb_hooks/utils/rooms.js"

const utc = (date) => Date.parse(date)

describe("toParis : heure d'hiver et heure d'été", () => {
  it("en hiver, Paris = UTC + 1 h", () => {
    const resultat = toParis(utc("2026-01-15T12:00Z"))
    expect(resultat).toEqual({ day: "2026-01-15", hour: "13:00" })
  })

  it("en été, Paris = UTC + 2 h", () => {
    expect(toParis(utc("2026-07-15T12:00Z"))).toEqual({ day: "2026-07-15", hour: "14:00" })
  })

  it("le décalage peut faire changer de jour", () => {
    expect(toParis(utc("2026-12-31T23:30Z"))).toEqual({ day: "2027-01-01", hour: "00:30" })
  })
})

describe("toParis : minute exacte du changement d'heure", () => {
  it("passage à l'heure d'été (29 mars 2026)", () => {
    expect(toParis(utc("2026-03-29T00:59Z")).hour).toBe("01:59") 
    expect(toParis(utc("2026-03-29T01:00Z")).hour).toBe("03:00") 
  })

  it("passage à l'heure d'hiver (25 octobre 2026)", () => {
    expect(toParis(utc("2026-10-25T00:59Z")).hour).toBe("02:59") 
    expect(toParis(utc("2026-10-25T01:00Z")).hour).toBe("02:00") 
  })
})

describe("parisOffsetMinutes : dates de changement sur plusieurs années", () => {
  it.each([
    ["2024-03-31T01:00Z", "2024-10-27T01:00Z"],
    ["2025-03-30T01:00Z", "2025-10-26T01:00Z"],
    ["2026-03-29T01:00Z", "2026-10-25T01:00Z"],
    ["2027-03-28T01:00Z", "2027-10-31T01:00Z"],
  ])("été du %s au %s", (debutEte, debutHiver) => {
    const minute = 60*1000
    expect(parisOffsetMinutes(utc(debutEte) - minute)).toBe(60)
    expect(parisOffsetMinutes(utc(debutEte))).toBe(120)
    expect(parisOffsetMinutes(utc(debutHiver) - minute)).toBe(120)
    expect(parisOffsetMinutes(utc(debutHiver))).toBe(60)
  })
})