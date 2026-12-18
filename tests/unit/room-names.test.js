import { describe, it, expect } from "vitest"
import { normalizeRoom, splitLocations } from "../../pb_hooks/utils/rooms.js"

const salles = (lieu) => splitLocations(lieu).map(normalizeRoom)

describe("normalizeRoom : une même salle écrite différemment", () => {
  it.each([
    ["en minuscules", "amphi b"],
    ["avec des espaces autour", "  AMPHI B  "],
    ["avec plusieurs espaces au milieu", "AMPHI   B"],
  ])("%s", (_, nom) => {
    expect(normalizeRoom(nom)).toBe("AMPHI B")
  })

  it("deux salles différentes restent différentes", () => {
    expect(normalizeRoom("B2")).not.toBe(normalizeRoom("B20"))
  })
})

describe("splitLocations : plusieurs salles pour un même cours", () => {
  it("une seule salle", () => {
    expect(salles("B2")).toEqual(["B2"])
  })

  it.each([
    ["une virgule échappée", "B2\\,B10"],
    ["une virgule simple", "B2,B10"],
    ["une virgule et un espace", "B2\\, b10"],
    ["un retour à la ligne échappé", "B2\\nB10"],
  ])("deux salles séparées par %s", (_, lieu) => {
    expect(salles(lieu)).toEqual(["B2", "B10"])
  })

  it("un point-virgule échappé ne sépare pas les salles", () => {
    expect(salles("B2\\;B10")).toEqual(["B2;B10"])
  })
})
