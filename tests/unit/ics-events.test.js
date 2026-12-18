import { describe, it, expect } from "vitest"
import { parseEvents } from "../../pb_hooks/utils/rooms.js"

const planning = (...lignes) => ["BEGIN:VCALENDAR", ...lignes, "END:VCALENDAR"].join("\r\n")
const evenement = (...lignes) => ["BEGIN:VEVENT", ...lignes, "END:VEVENT"]

describe("parseEvents : lecture des événements", () => {
  it("lit les champs d'un événement", () => {
    const [event] = parseEvents(planning(...evenement("DTSTART:20260115T080000Z", "LOCATION:B2")))
    expect(event.DTSTART.value).toBe("20260115T080000Z")
    expect(event.LOCATION.value).toBe("B2")
  })

  it("sépare plusieurs événements", () => {
    const events = parseEvents(planning(...evenement("LOCATION:B2"), ...evenement("LOCATION:B10")))
    expect(events.map((event) => event.LOCATION.value)).toEqual(["B2", "B10"])
  })

  it("ignore ce qui est en dehors d'un événement", () => {
    const events = parseEvents(planning("LOCATION:ESIR", ...evenement("LOCATION:B2")))
    expect(events).toHaveLength(1)
    expect(events[0].LOCATION.value).toBe("B2")
  })

  it("garde un événement sans lieu, sans lui en inventer un", () => {
    const events = parseEvents(planning(...evenement("LOCATION:B2"), ...evenement("SUMMARY:Réunion")))
    expect(events).toHaveLength(2)
    expect(events[1].LOCATION).toBeUndefined()
  })

  it("planning vide : aucun événement", () => {
    expect(parseEvents(planning())).toEqual([])
  })
})

describe("parseEvents : format des lignes", () => {
  it.each([
    ["un espace", " "],
    ["une tabulation", "\t"],
  ])("recolle une ligne coupée par %s", (_, debut) => {
    const [event] = parseEvents(planning(...evenement("LOCATION:Amphi", `${debut}théâtre`)))
    expect(event.LOCATION.value).toBe("Amphithéâtre")
  })

  it("accepte les retours à la ligne sans \\r", () => {
    const texte = planning(...evenement("LOCATION:Am", " phi")).replaceAll("\r\n", "\n")
    expect(parseEvents(texte)[0].LOCATION.value).toBe("Amphi")
  })

  it("sépare les paramètres de la valeur", () => {
    const [event] = parseEvents(planning(...evenement("DTSTART;TZID=Europe/Paris:20260115T080000")))
    expect(event.DTSTART).toEqual({ name: "DTSTART", params: "TZID=Europe/Paris", value: "20260115T080000" })
  })

  it("ne coupe pas sur un deux-points entre guillemets", () => {
    const [event] = parseEvents(planning(...evenement("LOCATION;ALTREP=\"http://exemple.fr\":B2")))
    expect(event.LOCATION.value).toBe("B2")
  })

  it("garde les deux-points de la valeur", () => {
    const [event] = parseEvents(planning(...evenement("SUMMARY:TD : groupe 1")))
    expect(event.SUMMARY.value).toBe("TD : groupe 1")
  })
})
