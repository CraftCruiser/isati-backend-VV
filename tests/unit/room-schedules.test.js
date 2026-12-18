import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { buildSchedules } from "../../pb_hooks/utils/rooms.js"

const cours = (debut, fin, salle = "B2") => ({
  DTSTART: { params: "", value: debut },
  DTEND: { params: "", value: fin },
  LOCATION: { params: "", value: salle },
})

const creneaux = (...events) => buildSchedules(events, { B2: "B2" }).schedules.B2

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime("2026-01-15T12:00Z")
})

afterEach(() => {
  vi.useRealTimers()
})

describe("buildSchedules : jours gardés", () => {
  it.each([
    ["hier", "20260114", 0],
    ["aujourd'hui", "20260115", 1],
    ["dans 3 jours", "20260118", 1],
    ["dans 4 jours", "20260119", 0],
  ])("cours %s", (_, jour, nombre) => {
    expect(creneaux(cours(`${jour}T080000`, `${jour}T100000`))).toHaveLength(nombre)
  })

  it("aujourd'hui est le jour à Paris, pas en UTC", () => {
    vi.setSystemTime("2026-01-15T23:30Z")
    expect(creneaux(cours("20260115T080000", "20260115T100000"))).toEqual([])
    expect(creneaux(cours("20260119T080000", "20260119T100000"))).toHaveLength(1)
  })

  it("les 3 jours peuvent passer au mois suivant", () => {
    vi.setSystemTime("2026-01-30T12:00Z")
    expect(creneaux(cours("20260202T080000", "20260202T100000"))).toHaveLength(1)
    expect(creneaux(cours("20260203T080000", "20260203T100000"))).toEqual([])
  })
})

describe("buildSchedules : créneaux des salles", () => {
  it("un cours qui dépasse minuit s'arrête à 23:59", () => {
    expect(creneaux(cours("20260115T220000", "20260116T010000")))
      .toEqual([{ day: "2026-01-15", startHour: "22:00", endHour: "23:59" }])
  })

  it("un cours dans deux salles occupe les deux", () => {
    const { schedules } = buildSchedules([cours("20260115T080000", "20260115T100000", "B2\\,B10")], { B2: "B2", B10: "B10" })
    const attendu = [{ day: "2026-01-15", startHour: "08:00", endHour: "10:00" }]
    expect(schedules).toEqual({ B2: attendu, B10: attendu })
  })

  it("une salle qui n'est pas configurée est ignorée", () => {
    const { schedules } = buildSchedules([cours("20260115T080000", "20260115T100000", "C3")], { B2: "B2" })
    expect(schedules).toEqual({ B2: [] })
  })

  it("une journée entière est ignorée et comptée", () => {
    const ferie = cours("20260115", "20260116")
    expect(buildSchedules([ferie], { B2: "B2" })).toEqual({ schedules: { B2: [] }, skippedAllDay: 1 })
  })
})
