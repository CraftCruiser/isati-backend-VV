import { describe, it, expect } from "vitest"
import { readConfig } from "../../pb_hooks/utils/rooms.js"

const URL_ICS = "https://exemple.fr/planning.ics"

const config = (room_names, ics_url = URL_ICS) => {
  const champs = { room_names, ics_url }
  return { getString: (nom) => champs[nom] }
}

describe("readConfig : configuration valide", () => {
  it("renvoie le lien et les salles", () => {
    expect(readConfig(config('["B2", "Amphi B"]'))).toEqual({
      url: URL_ICS,
      rooms: { "B2": "B2", "AMPHI B": "Amphi B" },
    })
  })

  it("une salle en double n'est gardée qu'une fois", () => {
    expect(readConfig(config('["Amphi B", " amphi  b "]')).rooms).toEqual({ "AMPHI B": "Amphi B" })
  })
})

describe("readConfig : configuration invalide", () => {
  it("lien manquant", () => {
    expect(() => readConfig(config('["B2"]', ""))).toThrow("ics_url manquant")
  })

  it.each([
    ["vide", ""],
    ["qui n'est pas du JSON", "B2, B10"],
    ["qui n'est pas un tableau", '{"salle":"B2"}'],
    ["avec un nom vide", '["B2", "  "]'],
    ["avec un nombre", '["B2", 10]'],
  ])("liste de salles %s", (_, salles) => {
    expect(() => readConfig(config(salles))).toThrow("room_names doit être un tableau JSON")
  })
})
