import { createServer } from "node:http"
import { once } from "node:events"
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest"
import { adminClient, newClient } from "./helpers/pb.js"

// Faux serveur ADE : chaque test choisit sa réponse.
let reponse
const ade = createServer((_, res) => {
  res.statusCode = reponse.status
  res.end(reponse.body)
})

// Demain, car la synchronisation ne garde que les prochains jours.
const demain = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" })

const planning = (...cours) => [
  "BEGIN:VCALENDAR",
  ...cours.flatMap(([debut, fin, salle]) => [
    "BEGIN:VEVENT",
    `DTSTART:${demain.replaceAll("-", "")}T${debut}00`,
    `DTEND:${demain.replaceAll("-", "")}T${fin}00`,
    `LOCATION:${salle}`,
    "END:VEVENT",
  ]),
  "END:VCALENDAR",
].join("\r\n")

let admin

beforeAll(async () => {
  ade.listen(0, "127.0.0.1")
  await once(ade, "listening")
  admin = await adminClient()
  await admin.collection("room_sync_config").create({
    ics_url: `http://127.0.0.1:${ade.address().port}/planning.ics`,
    room_names: ["B2", "B10"],
  })
})

afterAll(() => {
  ade.close()
})

const synchroniser = () => admin.send("/api/isati/sync-rooms", { method: "POST" })

// Lecture sans être connecté, comme la page Salles.
const salles = async () => {
  const rooms = await newClient().collection("rooms").getFullList({ sort: "name" })
  return rooms.map(({ name, edt }) => ({ name, edt }))
}

const etat = async () => (await newClient().collection("room_sync_config").getFullList())[0]

beforeEach(async () => {
  reponse = { status: 200, body: planning(["0800", "1000", "B2"]) }
  await synchroniser()
})

const ANCIENS_HORAIRES = [
  { name: "B10", edt: [] },
  { name: "B2", edt: [{ day: demain, startHour: "08:00", endHour: "10:00" }] },
]

describe("mise à jour des salles : planning disponible", () => {
  it("crée les salles configurées avec leurs horaires", async () => {
    expect(await salles()).toEqual(ANCIENS_HORAIRES)
    expect((await etat()).last_sync_status).toBe("success")
  })

  it("remplace les horaires quand le planning change", async () => {
    reponse.body = planning(["1400", "1600", "B10"])
    await synchroniser()
    expect(await salles()).toEqual([
      { name: "B10", edt: [{ day: demain, startHour: "14:00", endHour: "16:00" }] },
      { name: "B2", edt: [] },
    ])
  })
})

describe("mise à jour des salles : planning en panne", () => {
  it.each([
    ["erreur 500", { status: 500, body: "" }],
    ["page web au lieu du planning", { status: 200, body: "<html>Maintenance</html>" }],
    ["planning vide", { status: 200, body: planning() }],
  ])("%s : garde les anciens horaires et signale l'erreur", async (_, panne) => {
    reponse = panne
    await expect(synchroniser()).rejects.toMatchObject({ status: 500 })
    expect(await salles()).toEqual(ANCIENS_HORAIRES)
    expect((await etat()).last_sync_status).toBe("error")
  })
})
