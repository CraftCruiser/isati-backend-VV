import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, userClient } from "./helpers/pb.js"

const dansJours = (jours) => new Date(Date.now() + jours * 24 * 60 * 60 * 1000).toISOString()

let admin
let wei
let validateur

beforeAll(async () => {
  admin = await adminClient()
  wei = await admin.collection("weis").create({ title: "WEI preuves", year: "2098" })

  const policy = await admin.collection("policies").create({ action: "update", resource: "validations" })
  const role = await admin.collection("roles").create({
    code: "validateur",
    label: "Validateur",
    color: "#1055c9",
    policies: [policy.id],
  })
  validateur = await userClient(admin, { roles: [role.id] })
})

const creerDefi = (dates = {}) => admin.collection("challenges").create({
  wei: wei.id,
  title: "Pyramide humaine",
  scope: "individual",
  points: 10,
  proof_type: ["link"],
  start_date: dansJours(-1),
  end_date: dansJours(1),
  ...dates,
})

const creerEquipe = () => admin.collection("teams").create({ wei: wei.id, name: "Les bleus" })

const etudiantDans = async (equipe) => {
  const etudiant = await userClient(admin)
  await admin.collection("participations").create({
    wei: wei.id,
    user: etudiant.authStore.record.id,
    team: equipe.id,
    role: "student",
    state: "assigned",
  })
  return etudiant
}

const envoyer = (etudiant, defi) =>
  etudiant.collection("validations").create({ challenge: defi.id, proof_text: "https://exemple.fr/preuve" })

const preuves = (defi) =>
  admin.collection("validations").getFullList({ filter: `challenge = "${defi.id}"` })

describe("envoi d'une preuve", () => {
  it("cas normal : la preuve attend une validation", async () => {
    const equipe = await creerEquipe()
    const defi = await creerDefi()
    const etudiant = await etudiantDans(equipe)
    await envoyer(etudiant, defi)

    const envoyees = await preuves(defi)
    expect(envoyees).toHaveLength(1)
    expect(envoyees[0]).toMatchObject({
      user: etudiant.authStore.record.id,
      team: equipe.id,
      status: "pending",
      points_awarded: 0,
    })
  })

  it.each([
    ["pas encore commencé", { start_date: dansJours(1), end_date: dansJours(2) }],
    ["terminé", { start_date: dansJours(-2), end_date: dansJours(-1) }],
  ])("refusée si le défi est %s", async (_, dates) => {
    const defi = await creerDefi(dates)
    const etudiant = await etudiantDans(await creerEquipe())
    await expect(envoyer(etudiant, defi)).rejects.toMatchObject({
      status: 403,
      response: { data: { validations: { code: "challenge_closed" } } },
    })
    expect(await preuves(defi)).toEqual([])
  })

  it("refusée si l'étudiant n'a pas d'équipe", async () => {
    const defi = await creerDefi()
    await expect(envoyer(await userClient(admin), defi)).rejects.toMatchObject({
      status: 403,
      response: { data: { validations: { code: "not_assigned" } } },
    })
    expect(await preuves(defi)).toEqual([])
  })

  it("refusée si une preuve a déjà été envoyée", async () => {
    const defi = await creerDefi()
    const etudiant = await etudiantDans(await creerEquipe())
    await envoyer(etudiant, defi)
    await expect(envoyer(etudiant, defi)).rejects.toMatchObject({
      status: 403,
      response: { data: { validations: { code: "already_submitted" } } },
    })
    expect(await preuves(defi)).toHaveLength(1)
  })

  // Bug connu : le serveur vérifie le doublon puis enregistre, sans rien bloquer entre les deux
  it.fails("une seule est gardée si plusieurs sont envoyées en même temps", async () => {
    const etudiant = await etudiantDans(await creerEquipe())
    const nombres = []
    // Cinq défis de suite : sur un seul, le bug n'apparaît pas à chaque fois.
    for (let i = 0; i < 5; i++) {
      const defi = await creerDefi()
      await Promise.allSettled(Array.from({ length: 10 }, () => envoyer(etudiant, defi)))
      nombres.push((await preuves(defi)).length)
    }
    expect(nombres).toEqual([1, 1, 1, 1, 1])
  })
})

describe("revue d'une preuve", () => {
  const preuveEnvoyee = async () => {
    const equipe = await creerEquipe()
    const etudiant = await etudiantDans(equipe)
    const { id } = await envoyer(etudiant, await creerDefi())
    return { id, equipe, etudiant }
  }

  const revoir = (client, id, champs) => client.collection("validations").update(id, champs)
  const statut = async (id) => (await admin.collection("validations").getOne(id)).status
  const score = async (equipe) => (await admin.collection("team_scores").getOne(equipe.id)).score

  it("refusée sans la permission", async () => {
    const { id, etudiant } = await preuveEnvoyee()
    await expect(revoir(etudiant, id, { status: "accepted", points_awarded: 10 })).rejects.toMatchObject({
      status: 403,
      response: { data: { validations: { code: "insufficient_permissions" } } },
    })
    expect(await statut(id)).toBe("pending")
  })

  it("un motif est obligatoire pour refuser une preuve", async () => {
    const { id } = await preuveEnvoyee()
    await expect(revoir(validateur, id, { status: "refused" })).rejects.toMatchObject({
      status: 400,
      response: { data: { reason: { code: "validation_required" } } },
    })
    expect(await statut(id)).toBe("pending")

    await revoir(validateur, id, { status: "refused", reason: "Photo floue" })
    expect(await statut(id)).toBe("refused")
  })

  it("une preuve acceptée augmente le score de l'équipe", async () => {
    const { id, equipe } = await preuveEnvoyee()
    expect(await score(equipe)).toBe(0)
    await revoir(validateur, id, { status: "accepted", points_awarded: 10 })
    expect(await score(equipe)).toBe(10)
  })
})
