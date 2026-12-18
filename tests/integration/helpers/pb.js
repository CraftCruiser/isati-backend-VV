import { inject } from "vitest"
import PocketBase from "pocketbase"

export function newClient() {
  const pb = new PocketBase(inject("pbUrl"))
  pb.autoCancellation(false) 
  return pb
}

export async function adminClient() {
  const pb = newClient()
  const { email, password } = inject("pbAdmin")
  await pb.collection("_superusers").authWithPassword(email, password)
  return pb
}

let counter = 0
export function uniqueName(prefix = "user") {
  counter += 1
  return `${prefix}_${Date.now().toString(36)}_${counter}`
}

export const PASSWORD = "motdepasse123"

export async function createUser(admin, champs = {}) {
  const username = uniqueName()
  return admin.collection("users").create({
    username,
    email: `${username}@univ-rennes.fr`,
    emailVisibility: true,
    password: PASSWORD,
    passwordConfirm: PASSWORD,
    verified: true,
    ...champs,
  })
}


export async function userClient(admin, champs = {}) {
  const { email } = await createUser(admin, champs)
  const pb = newClient()
  await pb.collection("users").authWithPassword(email, PASSWORD)
  return pb
}


// Rôle qui a tous les droits du site. Il est partagé, car une permission ne peut exister qu'une fois.
export async function getAdminRole(admin) {
  const [existant] = await admin.collection("roles").getFullList({ filter: 'code = "admin"' })
  if (existant) return existant

  const policy = await admin.collection("policies").create({ action: "all", resource: "all" })
  return admin.collection("roles").create({ code: "admin", label: "Admin", color: "#1055c9", policies: [policy.id] })
}
