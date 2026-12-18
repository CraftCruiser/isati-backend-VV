import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, newClient, userClient } from "./helpers/pb.js"

const JEAN = { name: "Jean", role: "Président", pole: "Restreint" }

let admin
let etudiant
let responsable

const organigramme = (client) => client.collection("organigramme_member")

beforeAll(async () => {
  admin = await adminClient()

  const policies = await Promise.all(["create", "update", "delete"].map((action) =>
    admin.collection("policies").create({ action, resource: "organigramme_member" })))
  const role = await admin.collection("roles").create({
    code: "organigramme",
    label: "Organigramme",
    color: "#1055c9",
    policies: policies.map(({ id }) => id),
  })

  etudiant = await userClient(admin)
  responsable = await userClient(admin, { roles: [role.id] })
})

describe("organigramme : accès", () => {
  it("tout le monde peut le lire sans être connecté", async () => {
    const { id } = await organigramme(admin).create(JEAN)
    expect(await organigramme(newClient()).getOne(id)).toMatchObject(JEAN)
  })

  it("un étudiant ne peut ni ajouter, ni modifier, ni supprimer", async () => {
    const { id } = await organigramme(admin).create(JEAN)
    const { totalItems } = await organigramme(admin).getList()
    const refus = { status: 403, response: { data: { organigramme_member: { code: "insufficient_permissions" } } } }

    await expect(organigramme(etudiant).create(JEAN)).rejects.toMatchObject(refus)
    await expect(organigramme(etudiant).update(id, { name: "Pirate" })).rejects.toMatchObject(refus)
    await expect(organigramme(etudiant).delete(id)).rejects.toMatchObject(refus)

    expect((await organigramme(admin).getOne(id)).name).toBe("Jean")
    expect((await organigramme(admin).getList()).totalItems).toBe(totalItems)
  })

  it("un visiteur non connecté ne peut pas ajouter de membre", async () => {
    await expect(organigramme(newClient()).create(JEAN)).rejects.toMatchObject({ status: 400 })
  })

  it("une personne autorisée peut ajouter, modifier et supprimer", async () => {
    const { id } = await organigramme(responsable).create(JEAN)
    await organigramme(responsable).update(id, { role: "Trésorier" })
    expect((await organigramme(admin).getOne(id)).role).toBe("Trésorier")

    await organigramme(responsable).delete(id)
    await expect(organigramme(admin).getOne(id)).rejects.toMatchObject({ status: 404 })
  })
})

describe("organigramme : lien Instagram", () => {
  const ajouter = (instagram) => organigramme(responsable).create({ ...JEAN, instagram })

  it("accepte instagram.com", async () => {
    await expect(ajouter("https://instagram.com/isati")).resolves.toBeDefined()
  })

  it("refuse un autre site", async () => {
    await expect(ajouter("https://exemple.fr/isati")).rejects.toMatchObject({ status: 400 })
  })

  // Bug connu : le www est refusé, alors que le front le donne en exemple
  it.fails("accepte www.instagram.com", async () => {
    await expect(ajouter("https://www.instagram.com/isati")).resolves.toBeDefined()
  })
})
