import { test, after } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { initializeTestEnvironment, assertFails } from "@firebase/rules-unit-testing"
import { serverTimestamp, doc, setDoc, getDoc, updateDoc, deleteDoc } from "firebase/firestore"

const projectId = "demo-flux-p0"
const env = await initializeTestEnvironment({
  projectId,
  firestore: { host: "127.0.0.1", port: 8080, rules: readFileSync("firestore.rules", "utf8") }
})
after(() => env.cleanup())
await env.clearFirestore()
const db = env.authenticatedContext("alice", { email: "alice@example.org" }).firestore()
const goal = doc(db, "users/alice/goals/g")
const contribution = doc(db, "users/alice/contributions/c")
const fields = { userId: "alice", createdAt: serverTimestamp() }
const target = { ...fields, title: "Viagem", targetAmountCents: 100, initialAmountCents: 0, updatedAt: serverTimestamp() }
const payment = { ...fields, amountCents: 10, goalId: "g", date: serverTimestamp() }

test("cadastro, meta e aporte válidos", async () => {
  await setDoc(doc(db, "users/alice"), {
    id: "alice", displayName: "Alice", email: "alice@example.org", createdAt: serverTimestamp()
  })
  await setDoc(goal, target)
  await setDoc(contribution, payment)
  assert.equal((await getDoc(contribution)).data().amountCents, 10)
})

test("isolamento, inclusive para usuários sem login", async () => {
  for (const context of [env.unauthenticatedContext(), env.authenticatedContext("bob")]) {
    const other = context.firestore()
    await assertFails(getDoc(doc(other, goal.path)))
    await assertFails(getDoc(doc(other, contribution.path)))
    await assertFails(setDoc(doc(other, "users/alice/goals/x"), target))
  }
})

test("bloqueia alteração e exclusão de registros financeiros", async () => {
  await assertFails(updateDoc(contribution, { amountCents: 11 }))
  await assertFails(deleteDoc(goal))
  await assertFails(deleteDoc(contribution))
})

test("valida dono, vínculo, campos, data e limites monetários", async () => {
  for (const patch of [{ goalId: "missing" }, { userId: "bob" }, { date: new Date(0) },
    { extra: true }, { amountCents: 0 }, { amountCents: -1 }, { amountCents: 0.5 }, { amountCents: "1" }]) {
    await assertFails(setDoc(doc(db, "users/alice/contributions/x"), { ...payment, ...patch }))
  }
  for (const patch of [{ title: "  " }, { targetAmountCents: 0 }, { initialAmountCents: -1 }, { userId: "bob" }]) {
    await assertFails(setDoc(doc(db, "users/alice/goals/x"), { ...target, ...patch }))
  }
})

test("migração simulada, aplicada e repetida preserva reais e centavos", async () => {
  const path = "users/alice/goals/old"
  const entry = "users/alice/contributions/old"
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.firestore()
    await setDoc(doc(admin, path), { targetAmount: 1.15, initialAmount: 0 })
    await setDoc(doc(admin, entry), { goalId: "old", amount: 0.29 })
  })
  const run = (...args) => execFileSync(process.execPath, ["scripts/migrate.mjs", projectId, ...args], {
    env: { ...process.env, FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" }
  })
  run()
  assert.equal((await getDoc(doc(db, path))).data().targetAmountCents, undefined)
  run("--apply")
  run("--apply")
  assert.equal((await getDoc(doc(db, path))).data().targetAmountCents, 115)
  assert.deepEqual((await getDoc(doc(db, entry))).data(), { goalId: "old", amount: 0.29, amountCents: 29 })
})
