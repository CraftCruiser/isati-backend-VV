import { describe, it, expect } from "vitest"
import { adminClient, getAdminRole, newClient, userClient } from "../helpers/pb.js"

const synchroniser = (client) => client.send("/api/isati/sync-rooms", { method: "POST" })

describe("lancer la mise à jour des salles", () => {
  it("refusé à un visiteur non connecté", async () => {
    await expect(synchroniser(newClient())).rejects.toMatchObject({ status: 401 })
  })

  it("refusé à un étudiant", async () => {
    const etudiant = await userClient(await adminClient())
    await expect(synchroniser(etudiant)).rejects.toMatchObject({ status: 403 })
  })

  it("refusé même à un rôle qui a tous les droits du site", async () => {
    const admin = await adminClient()
    const role = await getAdminRole(admin)
    const adminDuSite = await userClient(admin, { roles: [role.id] })
    await expect(synchroniser(adminDuSite)).rejects.toMatchObject({ status: 403 })
  })
})
