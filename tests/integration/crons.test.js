import { DatabaseSync } from "node:sqlite"
import path from "node:path"
import { describe, it, expect, inject, vi, beforeAll } from "vitest"
import { adminClient, createUser } from "./helpers/pb.js"

const HEURE = 60 * 60 * 1000

let admin

beforeAll(async () => {
  admin = await adminClient()
})

const lancer = (tache) => admin.crons.run(tache)

describe("comptes non vérifiés", () => {

  const compteCree = async (date, champs = { verified: false }) => {
    const { id } = await createUser(admin, champs)
    const db = new DatabaseSync(path.join(inject("pbDataDir"), "data.db"), { timeout: 5_000 })
    db.prepare("UPDATE users SET created = ? WHERE id = ?").run(date.toISOString().replace("T", " "), id)
    db.close()
    return id
  }

  const existe = (id) => admin.collection("users").getOne(id).then(() => true, () => false)

  const nettoyer = async () => {
    const ancien = await compteCree(new Date(Date.now() - 48 * HEURE))
    await lancer("cleanup_unverified")
    await vi.waitFor(async () => expect(await existe(ancien)).toBe(false), { timeout: 5_000 })
  }

  it("supprime les anciens comptes, garde les récents et ceux qui sont vérifiés", async () => {
    const recent = await compteCree(new Date())
    const verifie = await compteCree(new Date(Date.now() - 48 * HEURE), { verified: true })
    await nettoyer()
    expect(await existe(recent)).toBe(true)
    expect(await existe(verifie)).toBe(true)
  })

  //bug connu
  it.fails("garde un compte créé hier à 23 h 59, il y a moins de 24 h", async () => {
    const hierSoir = await compteCree(new Date(new Date().setUTCHours(0, 0, 0, 0) - 1))
    await nettoyer()
    expect(await existe(hierSoir)).toBe(true)
  })
})

describe("rôle de chef d'équipe", () => {
  let role
  let chef

  beforeAll(async () => {
    role = await admin.collection("roles").create({ code: "team_leader_wei", label: "Chef d'équipe", color: "#1055c9" })
    const wei = await admin.collection("weis").create({
      title: "WEI terminé",
      year: "2020",
      weekend_ends_at: new Date(Date.now() - 8 * 24 * HEURE).toISOString(),
    })
    const equipe = await admin.collection("teams").create({ wei: wei.id, name: "Les rouges" })
    chef = await createUser(admin)
    await admin.collection("participations").create({
      wei: wei.id,
      user: chef.id,
      team: equipe.id,
      role: "team_leader",
      state: "assigned",
    })
  })

  const roles = async () => (await admin.collection("users").getOne(chef.id)).roles

  it("est donné automatiquement à un chef d'équipe", async () => {
    expect(await roles()).toEqual([role.id])
  })

  //bug connu
  it.fails("est retiré 7 jours après la fin du WEI", async () => {
    await lancer("wei_leader_role_cleanup")
    await vi.waitFor(async () => expect(await roles()).toEqual([]), { timeout: 2_000 })
  })
})
