import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, createUser, PASSWORD, userClient } from "../helpers/pb.js"

const dansJours = (jours) => new Date(Date.now() + jours * 24 * 60 * 60 * 1000).toISOString()

let admin
let curieux
let victime

beforeAll(async () => {
  admin = await adminClient()
  curieux = await userClient(admin)
  victime = await createUser(admin, { level: "ingenieur", emailVisibility: false })
})

const compteVictime = () => admin.collection("users").getOne(victime.id)

describe("compte d'un autre", () => {
  it("son email n'est pas visible", async () => {
    const compte = await curieux.collection("users").getOne(victime.id)
    expect(compte.username).toBe(victime.username)
    expect(compte.email).toBeUndefined()
  })

  it.each([
    ["le profil", { level: "preparatoire" }],
    ["le pseudo", { username: "pirate" }],
    ["le mot de passe", { oldPassword: PASSWORD, password: "pirate12345", passwordConfirm: "pirate12345" }],
  ])("impossible de modifier %s", async (_, champs) => {
    await expect(curieux.collection("users").update(victime.id, champs)).rejects.toMatchObject({ status: 403 })
    expect(await compteVictime()).toEqual(victime)
  })

  it("impossible de le supprimer avec son propre mot de passe", async () => {
    await expect(curieux.send("/api/isati/delete-user", {
      method: "POST",
      body: { id: victime.id, password: PASSWORD },
    })).rejects.toMatchObject({ status: 403 })
    expect(await compteVictime()).toEqual(victime)
  })
})

describe("preuve d'un autre", () => {
  let auteur
  let defi
  let preuve

  // Le curieux est dans la même équipe que l'auteur : même là, la preuve reste privée.
  beforeAll(async () => {
    auteur = await userClient(admin)
    const wei = await admin.collection("weis").create({ title: "WEI sécurité", year: "2097" })
    const equipe = await admin.collection("teams").create({ wei: wei.id, name: "Les verts" })
    for (const client of [auteur, curieux]) {
      await admin.collection("participations").create({
        wei: wei.id,
        user: client.authStore.record.id,
        team: equipe.id,
        role: "student",
        state: "assigned",
      })
    }
    defi = await admin.collection("challenges").create({
      wei: wei.id,
      title: "Pyramide humaine",
      scope: "individual",
      points: 10,
      proof_type: ["link"],
      start_date: dansJours(-1),
      end_date: dansJours(1),
    })
    preuve = await auteur.collection("validations").create({ challenge: defi.id, proof_text: "https://exemple.fr/preuve" })
  })

  it("impossible de la lire", async () => {
    expect((await auteur.collection("validations").getOne(preuve.id)).proof_text).toBe("https://exemple.fr/preuve")
    await expect(curieux.collection("validations").getOne(preuve.id)).rejects.toMatchObject({ status: 404 })
    expect(await curieux.collection("validations").getFullList({ filter: `id = "${preuve.id}"` })).toEqual([])
  })

  it("impossible de la modifier ou de la supprimer", async () => {
    const avant = await admin.collection("validations").getOne(preuve.id)
    await expect(curieux.collection("validations").update(preuve.id, { reason: "pirate" })).rejects.toMatchObject({ status: 403 })
    await expect(curieux.collection("validations").delete(preuve.id)).rejects.toMatchObject({ status: 403 })
    expect(await admin.collection("validations").getOne(preuve.id)).toEqual(avant)
  })

  it("impossible d'en envoyer une au nom d'un autre", async () => {
    const { id } = await curieux.collection("validations").create({
      challenge: defi.id,
      user: victime.id,
      proof_text: "https://exemple.fr/pirate",
    })
    expect((await admin.collection("validations").getOne(id)).user).toBe(curieux.authStore.record.id)
  })
})
