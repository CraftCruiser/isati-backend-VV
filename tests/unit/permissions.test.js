import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { checkPermission, hasPermission } from "../../pb_hooks/utils/permissions.js"
import { erreur, stubPocketBaseErrors } from "./helpers.js"

const record = (champs) => ({ get: (champ) => champs[champ] })

const base = {
  roles: {
    validateur: record({ policies: ["voir_preuves", "modifier_preuves"] }),
    organigramme: record({ policies: ["modifier_organigramme"] }),
    admin: record({ policies: ["tout"] }),
    tout_voir: record({ policies: ["voir_tout"] }),
    sans_permission: record({ policies: [] }),
  },
  policies: {
    voir_preuves: record({ action: "view", resource: "validations" }),
    modifier_preuves: record({ action: "update", resource: "validations" }),
    modifier_organigramme: record({ action: "update", resource: "organigramme_member" }),
    tout: record({ action: "all", resource: "all" }),
    voir_tout: record({ action: "view", resource: "all" }),
  },
}

const utilisateur = (...roles) => ({ auth: record({ roles }) })

beforeEach(() => {
  stubPocketBaseErrors()
  vi.stubGlobal("$app", {
    findRecordsByIds: (collection, ids) => ids.map((id) => base[collection][id]),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("hasPermission : accès autorisé", () => {
  it("permission exacte", () => {
    expect(hasPermission(utilisateur("validateur"), "validations", "update")).toBe(true)
  })

  it("all:all donne tous les droits", () => {
    expect(hasPermission(utilisateur("admin"), "weis", "delete")).toBe(true)
  })

  it("les permissions de plusieurs rôles s'ajoutent", () => {
    const e = utilisateur("validateur", "organigramme")
    expect(hasPermission(e, "validations", "view")).toBe(true)
    expect(hasPermission(e, "organigramme_member", "update")).toBe(true)
  })
})

describe("hasPermission : accès refusé", () => {
  it.each([
    ["aucun rôle", [], "validations", "update"],
    ["rôle sans permission", ["sans_permission"], "validations", "update"],
    ["bonne action, mauvaise ressource", ["validateur"], "weis", "update"],
    ["bonne ressource, mauvaise action", ["validateur"], "validations", "delete"],
    ["all sur la ressource seulement", ["tout_voir"], "validations", "delete"],
  ])("%s", (_, roles, resource, action) => {
    expect(hasPermission(utilisateur(...roles), resource, action)).toBe(false)
  })

  it("utilisateur non connecté : erreur 401", () => {
    const err = erreur(() => hasPermission({ auth: null }, "validations", "view"))
    expect(err.status).toBe(401)
    expect(err.data.account.code).toBe("not_authenticated")
  })
})

describe("checkPermission : bloque la requête", () => {
  it("ne fait rien si la permission existe", () => {
    expect(() => checkPermission(utilisateur("validateur"), "validations", "update")).not.toThrow()
  })

  it("erreur 403 sans la permission", () => {
    const err = erreur(() => checkPermission(utilisateur(), "validations", "update"))
    expect(err.status).toBe(403)
    expect(err.data.validations.code).toBe("insufficient_permissions")
  })
})
