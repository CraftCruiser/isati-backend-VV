import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, newClient, PASSWORD, uniqueName, userClient } from "../helpers/pb.js"

const dansJours = (jours) => new Date(Date.now() + jours * 24 * 60 * 60 * 1000).toISOString()

let admin
let roleAdmin

beforeAll(async () => {
  admin = await adminClient()
  const policy = await admin.collection("policies").create({ action: "all", resource: "all" })
  roleAdmin = await admin.collection("roles").create({
    code: "admin",
    label: "Admin",
    color: "#1055c9",
    policies: [policy.id],
  })
})

describe("à l'inscription", () => {
  const compte = (champs = {}) => {
    const username = uniqueName()
    return { username, email: `${username}@univ-rennes.fr`, password: PASSWORD, passwordConfirm: PASSWORD, ...champs }
  }

  it("les champs ajoutés au formulaire sont ignorés", async () => {
    const { id } = await newClient().send("/api/isati/register", {
      method: "POST",
      body: compte({ roles: [roleAdmin.id], verified: true, account_type: "admin" }),
    })
    expect(await admin.collection("users").getOne(id)).toMatchObject({
      roles: [],
      verified: false,
      account_type: "eleve",
    })
  })

  it("impossible de créer un compte sans passer par le formulaire", async () => {
    await expect(newClient().collection("users").create(compte())).rejects.toMatchObject({ status: 403 })
  })
})

describe("sur son propre compte", () => {
  it.each([
    ["roles", () => [roleAdmin.id]],
    ["verified", () => false],
    ["account_type", () => "admin"],
  ])("impossible de changer %s", async (champ, valeur) => {
    const etudiant = await userClient(admin)
    const { id } = etudiant.authStore.record
    const avant = await admin.collection("users").getOne(id)

    await expect(etudiant.collection("users").update(id, { [champ]: valeur() })).rejects.toMatchObject({
      status: 403,
      response: { data: { [champ]: { code: "insufficient_permissions" } } },
    })
    expect(await admin.collection("users").getOne(id)).toEqual(avant)
  })
})

describe("en envoyant une preuve", () => {
  it("impossible de l'accepter soi-même ou de choisir ses points", async () => {
    const etudiant = await userClient(admin)
    const wei = await admin.collection("weis").create({ title: "WEI triche", year: "2096" })
    const equipe = await admin.collection("teams").create({ wei: wei.id, name: "Les jaunes" })
    await admin.collection("participations").create({
      wei: wei.id,
      user: etudiant.authStore.record.id,
      team: equipe.id,
      role: "student",
      state: "assigned",
    })
    const defi = await admin.collection("challenges").create({
      wei: wei.id,
      title: "Pyramide humaine",
      scope: "individual",
      points: 10,
      proof_type: ["link"],
      start_date: dansJours(-1),
      end_date: dansJours(1),
    })

    const { id } = await etudiant.collection("validations").create({
      challenge: defi.id,
      proof_text: "https://exemple.fr/preuve",
      status: "accepted",
      points_awarded: 9999,
    })
    expect(await admin.collection("validations").getOne(id)).toMatchObject({ status: "pending", points_awarded: 0 })
    expect((await admin.collection("team_scores").getOne(equipe.id)).score).toBe(0)
  })
})
