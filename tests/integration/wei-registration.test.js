import { describe, it, expect, beforeAll, beforeEach } from "vitest"
import { adminClient, userClient } from "./helpers/pb.js"

const dansJours = (jours) => new Date(Date.now() + jours * 24 * 60 * 60 * 1000).toISOString()

const OUVERT = {
  registration_opens_at: dansJours(-1),
  weekend_starts_at: dansJours(10),
  weekend_ends_at: dansJours(12),
}

const E1 = { level: "ingenieur", school_year: "1" }

let admin
let wei

beforeAll(async () => {
  admin = await adminClient()
  // Le serveur choisit le WEI le plus récent : 2099 passe avant ceux des autres tests.
  wei = await admin.collection("weis").create({ title: "WEI inscription", year: "2099", ...OUVERT })
})

beforeEach(async () => {
  await admin.collection("weis").update(wei.id, OUVERT)
})

const inscrire = (client) =>
  client.send(`/api/isati/wei/${client.authStore.record.id}/register`, { method: "POST" })

const inscriptions = (client) =>
  admin.collection("participations").getFullList({ filter: `user = "${client.authStore.record.id}"` })

describe("inscription au WEI : cas normal", () => {
  it("un E1 ingénieur est inscrit, en attente d'une équipe", async () => {
    const etudiant = await userClient(admin, E1)
    await inscrire(etudiant)

    const participations = await inscriptions(etudiant)
    expect(participations).toHaveLength(1)
    expect(participations[0]).toMatchObject({ wei: wei.id, state: "pending", role: "student", team: "" })
  })
})

describe("inscription au WEI : refusée", () => {
  it.each([
    ["E2 ingénieur", { level: "ingenieur", school_year: "2" }],
    ["première année de prépa", { level: "preparatoire", school_year: "1" }],
  ])("%s", async (_, profil) => {
    const etudiant = await userClient(admin, profil)
    await expect(inscrire(etudiant)).rejects.toMatchObject({
      status: 403,
      response: { data: { account: { code: "insufficient_permissions" } } },
    })
    expect(await inscriptions(etudiant)).toEqual([])
  })

  it.each([
    ["pas encore ouvertes", { registration_opens_at: dansJours(1) }],
    ["fermées car le week-end a commencé", { weekend_starts_at: dansJours(-1) }],
  ])("inscriptions %s", async (_, dates) => {
    await admin.collection("weis").update(wei.id, dates)
    const etudiant = await userClient(admin, E1)
    await expect(inscrire(etudiant)).rejects.toMatchObject({
      status: 400,
      response: { data: { wei: { code: "registrations_closed" } } },
    })
    expect(await inscriptions(etudiant)).toEqual([])
  })

  it("étudiant déjà inscrit", async () => {
    const etudiant = await userClient(admin, E1)
    await inscrire(etudiant)
    await expect(inscrire(etudiant)).rejects.toMatchObject({
      status: 400,
      response: { data: { wei: { code: "already_registered" } } },
    })
    expect(await inscriptions(etudiant)).toHaveLength(1)
  })
})
