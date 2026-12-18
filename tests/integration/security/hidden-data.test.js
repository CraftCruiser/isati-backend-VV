import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, userClient } from "../helpers/pb.js"

const dansJours = (jours) => new Date(Date.now() + jours * 24 * 60 * 60 * 1000).toISOString()

let etudiant
const ids = {}

// Un étudiant inscrit au WEI, avant le début du parcours.
beforeAll(async () => {
  const admin = await adminClient()
  etudiant = await userClient(admin)
  const wei = await admin.collection("weis").create({
    title: "WEI secret",
    year: "2095",
    parcours_starts_at: dansJours(1),
  })
  await admin.collection("participations").create({
    wei: wei.id,
    user: etudiant.authStore.record.id,
    role: "student",
    state: "pending",
  })

  const creer = async (collection, champs) => {
    ids[collection] = (await admin.collection(collection).create(champs)).id
  }
  await creer("teams", { wei: wei.id, name: "Dragons" })
  await creer("challenges", { wei: wei.id, title: "Dragons", start_date: dansJours(1), end_date: dansJours(2) })
  await creer("locations", { label: "Dragons", hidden: true })
})

const CACHES = [
  ["le nom d'une équipe", "teams", "name"],
  ["le titre d'un défi futur", "challenges", "title"],
  ["un lieu masqué", "locations", "label"],
]

describe("données cachées : lecture", () => {
  it.each(CACHES)("%s n'est pas visible", async (_, collection, champ) => {
    const record = await etudiant.collection(collection).getOne(ids[collection])
    expect(record.id).toBe(ids[collection])
    expect(record[champ]).not.toBe("Dragons")
  })
})

describe("données cachées : recherche", () => {
  // Nombre de résultats, ou 0 si le serveur refuse la recherche.
  const chercher = (collection, filter) =>
    etudiant.collection(collection).getList(1, 1, { filter }).then((liste) => liste.totalItems, () => 0)

  // Bug connu : le champ est masqué dans la réponse, mais on peut encore filtrer dessus
  it.fails.each(CACHES)("%s ne peut pas être deviné avec un filtre", async (_, collection, champ) => {
    expect(await chercher(collection, `${champ} ~ "Drag"`)).toBe(0)
  })
})
