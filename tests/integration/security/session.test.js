import { describe, it, expect, beforeEach } from "vitest"
import { adminClient, newClient, PASSWORD, userClient } from "../helpers/pb.js"

const NOUVEAU = "nouveau12345"

let etudiant
let voleur

// Le voleur a récupéré le token de l'étudiant, mais pas son mot de passe.
beforeEach(async () => {
  etudiant = await userClient(await adminClient())
  voleur = newClient()
  voleur.authStore.save(etudiant.authStore.token, etudiant.authStore.record)
})

const changerMotDePasse = (client, champs = {}) =>
  client.collection("users").update(client.authStore.record.id, {
    password: NOUVEAU,
    passwordConfirm: NOUVEAU,
    ...champs,
  })

describe("token volé", () => {
  it("ne marche plus après un changement de mot de passe", async () => {
    await expect(voleur.collection("users").authRefresh()).resolves.toBeDefined()
    await changerMotDePasse(etudiant, { oldPassword: PASSWORD })
    await expect(voleur.collection("users").authRefresh()).rejects.toMatchObject({ status: 401 })
  })

  it("ne suffit pas pour changer le mot de passe", async () => {
    await expect(changerMotDePasse(voleur)).rejects.toMatchObject({
      status: 400,
      response: { data: { oldPassword: { code: "validation_required" } } },
    })
    const { email } = etudiant.authStore.record
    await expect(newClient().collection("users").authWithPassword(email, PASSWORD)).resolves.toBeDefined()
  })
})
