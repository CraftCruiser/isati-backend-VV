import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { checkUpdateUsernameValidation, touchUsernameChangedAt } from "../../pb_hooks/utils/username.js"
import { erreur, stubPocketBaseErrors } from "./helpers.js"

const MAINTENANT = "2026-01-15T12:00:00.000Z"

const requete = ({ avant = "alice", apres = "alice2", modifieLe = "", auteur = "id_alice" } = {}) => {
  const ancien = { id: "id_alice", username: avant, username_changed_at: modifieLe }
  const nouveau = { ...ancien, username: apres }
  return {
    auth: { id: auteur },
    record: {
      get: (champ) => nouveau[champ],
      set: (champ, valeur) => { nouveau[champ] = valeur },
      original: () => ({ get: (champ) => ancien[champ] }),
    },
  }
}

beforeEach(() => {
  stubPocketBaseErrors()
  vi.useFakeTimers()
  vi.setSystemTime(MAINTENANT)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("checkUpdateUsernameValidation : délai de 14 jours", () => {
  it("premier changement : accepté", () => {
    expect(() => checkUpdateUsernameValidation(requete())).not.toThrow()
  })

  it("14 jours exactement : accepté", () => {
    expect(() => checkUpdateUsernameValidation(requete({ modifieLe: "2026-01-01 12:00:00.000Z" }))).not.toThrow()
  })

  it.each([
    ["il manque 1 ms", "2026-01-01 12:00:00.001Z", 1],
    ["il manque 1 jour", "2026-01-02 12:00:00.000Z", 1],
    ["il manque un peu plus de 1 jour", "2026-01-02 12:00:00.001Z", 2],
    ["le pseudo vient de changer", "2026-01-15 12:00:00.000Z", 14],
  ])("%s : refusé", (_, modifieLe, jours) => {
    const err = erreur(() => checkUpdateUsernameValidation(requete({ modifieLe })))
    expect(err.status).toBe(400)
    expect(err.data.username.code).toBe("username_cooldown_active")
    expect(err.data.username.message).toContain(`dans ${jours} jour(s)`)
  })
})

describe("checkUpdateUsernameValidation : autres règles", () => {
  it("pseudo inchangé : accepté même pendant le délai", () => {
    expect(() => checkUpdateUsernameValidation(requete({ apres: "alice", modifieLe: MAINTENANT }))).not.toThrow()
  })

  it("pseudo d'un autre : refusé", () => {
    const err = erreur(() => checkUpdateUsernameValidation(requete({ auteur: "id_bob" })))
    expect(err.status).toBe(403)
    expect(err.data.username.code).toBe("insufficient_permissions")
  })
})

describe("touchUsernameChangedAt : date du changement", () => {
  it("enregistre la date si le pseudo change", () => {
    const e = requete()
    touchUsernameChangedAt(e)
    expect(e.record.get("username_changed_at")).toEqual(new Date(MAINTENANT))
  })

  it("ne relance pas le délai si le pseudo ne change pas", () => {
    const e = requete({ apres: "alice", modifieLe: "2026-01-01 12:00:00.000Z" })
    touchUsernameChangedAt(e)
    expect(e.record.get("username_changed_at")).toBe("2026-01-01 12:00:00.000Z")
  })
})
