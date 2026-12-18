import { describe, it, expect } from "vitest"
import { mergeCourses } from "../../pb_hooks/utils/rooms.js"

const cours = (startHour, endHour, day = "2026-01-15") => ({ day, startHour, endHour })

describe("mergeCourses : écart entre deux cours", () => {
  it("15 min d'écart : un seul créneau", () => {
    const resultat = mergeCourses([cours("08:00", "10:00"), cours("10:15", "12:00")])
    expect(resultat).toEqual([cours("08:00", "12:00")])
  })

  it("16 min d'écart : deux créneaux", () => {
    const resultat = mergeCourses([cours("08:00", "10:00"), cours("10:16", "12:00")])
    expect(resultat).toEqual([cours("08:00", "10:00"), cours("10:16", "12:00")])
  })

  it("trois cours qui se suivent : un seul créneau", () => {
    const resultat = mergeCourses([cours("08:00", "10:00"), cours("10:15", "12:00"), cours("12:15", "14:00")])
    expect(resultat).toEqual([cours("08:00", "14:00")])
  })
})

describe("mergeCourses : cours qui se chevauchent", () => {
  it("garde la fin la plus tardive", () => {
    const resultat = mergeCourses([cours("08:00", "10:00"), cours("09:00", "11:00")])
    expect(resultat).toEqual([cours("08:00", "11:00")])
  })

  it("un cours court ne raccourcit pas un cours long", () => {
    const resultat = mergeCourses([cours("08:00", "12:00"), cours("09:00", "10:00")])
    expect(resultat).toEqual([cours("08:00", "12:00")])
  })
})

describe("mergeCourses : ordre et jours", () => {
  it("les cours peuvent arriver dans le désordre", () => {
    const resultat = mergeCourses([cours("14:00", "16:00"), cours("10:15", "12:00"), cours("08:00", "10:00")])
    expect(resultat).toEqual([cours("08:00", "12:00"), cours("14:00", "16:00")])
  })

  it("deux jours différents ne sont pas fusionnés", () => {
    const lundi = cours("08:00", "10:00", "2026-01-12")
    const mardi = cours("10:00", "12:00", "2026-01-13")
    expect(mergeCourses([mardi, lundi])).toEqual([lundi, mardi])
  })

  it("aucun cours : aucun créneau", () => {
    expect(mergeCourses([])).toEqual([])
  })
})
