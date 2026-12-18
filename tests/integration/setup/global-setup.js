// Démarre un PocketBase jetable pour les tests d'intégration :
// base vide dans un dossier temporaire, port 8091 pour ne pas gêner un serveur de dev.

import { spawn, execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const ROOT = path.resolve(import.meta.dirname, "../../..")
const BIN = path.join(ROOT, process.platform === "win32" ? "pocketbase.exe" : "pocketbase")
const HOST = "127.0.0.1:8091"
const URL = `http://${HOST}`
const ADMIN = { email: "admin@test.local", password: "admintest" }

async function waitForServer() {

  for (let i = 0; i < 100; i++) {
    const res = await fetch(`${URL}/api/health`).catch(() => null)
    if (res?.ok) return
    await new Promise((r) => setTimeout(r, 100))
  }

  throw new Error("PocketBase n'a pas démarré")
}

export default async function setup({ provide }) {
  const dataDir = mkdtempSync(path.join(tmpdir(), "isati-pb-test-"))
  const options = [
    `--dir=${dataDir}`,
    `--hooksDir=${path.join(ROOT, "pb_hooks")}`,
    `--migrationsDir=${path.join(ROOT, "pb_migrations")}`,
    "--automigrate=false",
  ]

  execFileSync(BIN, ["superuser", "upsert", ADMIN.email, ADMIN.password, ...options], { stdio: "pipe" })

  const server = spawn(BIN, ["serve", `--http=${HOST}`, ...options], { stdio: ["ignore", "ignore", "inherit"] })
  await waitForServer()

  provide("pbUrl", URL)
  provide("pbAdmin", ADMIN)
  provide("pbDataDir", dataDir)

  return async () => {
    server.kill()
    await new Promise((r) => server.once("exit", r))
    rmSync(dataDir, { recursive: true, force: true })
  }
}
