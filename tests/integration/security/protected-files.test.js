import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, userClient } from "../helpers/pb.js"

const CONTENU = "photo privée"

let auteur
let curieux
let preuve

beforeAll(async () => {
  const admin = await adminClient()
  auteur = await userClient(admin)
  curieux = await userClient(admin)
  const defi = await admin.collection("challenges").create({ title: "Pyramide humaine", scope: "individual" })
  preuve = await admin.collection("validations").create({
    challenge: defi.id,
    user: auteur.authStore.record.id,
    status: "pending",
    proof_file: [new File([CONTENU], "preuve.png", { type: "image/png" })],
  })
})

// Même en connaissant l'adresse exacte du fichier, il faut un jeton.
const telecharger = (token) => fetch(auteur.files.getURL(preuve, preuve.proof_file[0], { token }))

describe("fichier d'une preuve", () => {
  it("l'auteur peut le télécharger", async () => {
    const res = await telecharger(await auteur.files.getToken())
    expect(res.status).toBe(200)
    expect(await res.text()).toBe(CONTENU)
  })

  it("refusé sans jeton", async () => {
    expect((await telecharger()).status).toBe(404)
  })

  it("refusé avec le jeton d'un autre étudiant", async () => {
    expect((await telecharger(await curieux.files.getToken())).status).toBe(404)
  })
})
