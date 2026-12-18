import { describe, it, expect, beforeAll } from "vitest"
import { adminClient, newClient, uniqueName } from "./helpers/pb.js"

let admin

beforeAll(async () => {
  admin = await adminClient()
})

const formulaire = (champs = {}) => {
  const username = uniqueName()
  return {
    username,
    email: `${username}@univ-rennes.fr`,
    password: "motdepasse123",
    passwordConfirm: "motdepasse123",
    ...champs,
  }
}

const inscrire = (body) => newClient().send("/api/isati/register", { method: "POST", body })

const comptes = (champ, valeur) =>
  admin.collection("users").getFullList({ filter: admin.filter(`${champ} = {:valeur}`, { valeur }) })

describe("inscription : cas normal", () => {
  it("crée un compte élève, non vérifié et sans rôle", async () => {
    const body = formulaire()
    const reponse = await inscrire(body)

    const [compte] = await comptes("username", body.username)
    expect(reponse).toEqual({ id: compte.id, email: body.email })
    expect(compte).toMatchObject({ email: body.email, account_type: "eleve", verified: false, roles: [] })
  })

  it("accepte une adresse etudiant.univ-rennes.fr", async () => {
    const body = formulaire({ email: `${uniqueName()}@etudiant.univ-rennes.fr` })
    await inscrire(body)
    expect(await comptes("email", body.email)).toHaveLength(1)
  })
})

describe("inscription : refusée sans créer de compte", () => {
  it.each([
    ["domaine extérieur", { email: "alice@gmail.com" }, "email", "validation_invalid_email"],
    ["faux domaine de l'université", { email: "alice@univ-rennes.fr.evil.com" }, "email", "validation_invalid_email"],
    ["mots de passe différents", { passwordConfirm: "autre12345" }, "passwordConfirm", "validation_values_mismatch"],
  ])("%s", async (_, champs, champ, code) => {
    const body = formulaire(champs)
    await expect(inscrire(body)).rejects.toMatchObject({
      status: 400,
      response: { data: { [champ]: { code } } },
    })
    expect(await comptes("username", body.username)).toEqual([])
  })
})

describe("inscription : compte déjà existant", () => {
  it.each(["username", "email"])("%s déjà pris", async (champ) => {
    const premier = formulaire()
    await inscrire(premier)

    const second = formulaire({ [champ]: premier[champ] })
    await expect(inscrire(second)).rejects.toMatchObject({
      status: 400,
      response: { data: { [champ]: { code: "validation_not_unique" } } },
    })
    expect(await comptes(champ, premier[champ])).toHaveLength(1)
  })
})
