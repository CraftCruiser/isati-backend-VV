import { describe, it, expect } from "vitest"
import { toParis } from "../../pb_hooks/utils/rooms.js"

describe("toParis", () => {
  it("en hiver, Paris = UTC + 1 h", () => {
    const resultat = toParis(Date.parse("2026-01-15T12:00Z"))
    expect(resultat).toEqual({ day: "2026-01-15", hour: "13:00" })
  })
})