import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, createUser, newClient, PASSWORD } from "./helpers/pb.js"

let admin

beforeAll(async () => {
  admin = await adminClient()
})

const connecter = (email, password = PASSWORD) =>
  newClient().collection("users").authWithPassword(email, password)

describe("connexion : email vérifié ou non", () => {
  it("refusée tant que l'email n'est pas vérifié, acceptée ensuite", async () => {
    const { id, email } = await createUser(admin, { verified: false })
    await expect(connecter(email)).rejects.toMatchObject({
      status: 400,
      response: { data: { email: { code: "email_not_verified" } } },
    })

    await admin.collection("users").update(id, { verified: true })
    const { token, record } = await connecter(email)
    expect(token).not.toBe("")
    expect(record.id).toBe(id)
  })
})

describe("connexion : mauvais identifiants", () => {
  it("mauvais mot de passe et compte inconnu donnent la même erreur", async () => {
    const { email } = await createUser(admin)
    const mauvais = await connecter(email, "mauvais12345").catch((err) => err)
    const inconnu = await connecter("personne@univ-rennes.fr").catch((err) => err)

    expect(mauvais.status).toBe(400)
    expect(inconnu.status).toBe(400)
    expect(inconnu.response).toEqual(mauvais.response)
  })
})
