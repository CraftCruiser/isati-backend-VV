import { spawn } from "node:child_process"
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest"
import { adminClient, createUser, newClient, PASSWORD } from "./helpers/pb.js"

// Mailpit remplace Amazon SES : il garde les mails au lieu de les envoyer.
const MAILPIT = "http://127.0.0.1:8026"
const SMTP_PORT = 1026

let admin
let mailpit

beforeAll(async () => {
  admin = await adminClient()
  mailpit = spawn("mailpit", ["--listen=127.0.0.1:8026", `--smtp=127.0.0.1:${SMTP_PORT}`], { stdio: "ignore" })
  await vi.waitFor(() => fetch(MAILPIT), { timeout: 10_000 })

  await admin.settings.update({
    smtp: { enabled: true, host: "127.0.0.1", port: SMTP_PORT, tls: false },
  })
})

afterAll(async () => {
  mailpit.kill()
  await admin.settings.update({ smtp: { enabled: false } })
})

const mailsDe = async (email) => {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
  return (await res.json()).messages
}

// Attend le mail, puis récupère le jeton dans son lien.
const jetonDuMail = async (email, lien) => {
  const [mail] = await vi.waitFor(async () => {
    const mails = await mailsDe(email)
    expect(mails).toHaveLength(1)
    return mails
  }, { timeout: 5_000 })
  const { HTML } = await (await fetch(`${MAILPIT}/api/v1/message/${mail.ID}`)).json()
  return HTML.match(new RegExp(`${lien}/([\\w.-]+)`))[1]
}

const connecter = (email, password) =>
  newClient().collection("users").authWithPassword(email, password)

describe("mail de vérification", () => {
  it("le lien reçu permet de se connecter", async () => {
    const { email } = await createUser(admin, { verified: false })
    await newClient().collection("users").requestVerification(email)

    const jeton = await jetonDuMail(email, "confirm-verification")
    await expect(connecter(email, PASSWORD)).rejects.toMatchObject({ status: 400 })
    await newClient().collection("users").confirmVerification(jeton)
    await expect(connecter(email, PASSWORD)).resolves.toBeDefined()
  })
})

describe("mot de passe oublié", () => {
  it("le lien reçu permet de changer le mot de passe", async () => {
    const { email } = await createUser(admin)
    await newClient().collection("users").requestPasswordReset(email)

    const jeton = await jetonDuMail(email, "confirm-password-reset")
    await newClient().collection("users").confirmPasswordReset(jeton, "nouveau12345", "nouveau12345")
    await expect(connecter(email, "nouveau12345")).resolves.toBeDefined()
    await expect(connecter(email, PASSWORD)).rejects.toMatchObject({ status: 400 })
  })
})
