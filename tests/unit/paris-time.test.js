import { describe, it, expect } from "vitest"
import { toParis } from "../../pb_hooks/utils/rooms.js"

describe("toParis : heure d'hiver et heure d'été", () => {
  it("en hiver, Paris = UTC + 1 h", () => {
    const resultat = toParis(Date.parse("2026-01-15T12:00Z"))
    expect(resultat).toEqual({ day: "2026-01-15", hour: "13:00" })
  })

  it("en été, Paris = UTC + 2 h", () => {
    expect(toParis(utc("2026-07-15T12:00Z"))).toEqual({ day: "2026-07-15", hour: "14:00" })
  })

  it("le décalage peut faire changer de jour", () => {
    expect(toParis(utc("2026-12-31T23:30Z"))).toEqual({ day: "2027-01-01", hour: "00:30" })
  })
})