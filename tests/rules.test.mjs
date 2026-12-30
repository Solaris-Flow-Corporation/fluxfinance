import { test, after } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { initializeTestEnvironment, assertFails } from "@firebase/rules-unit-testing"
import { recordPayment, historyPage, pageSize } from "../src/lib/contributions.ts"
import { writeBatch, getDocs, serverTimestamp, doc, setDoc, getDoc, updateDoc, deleteDoc } from "firebase/firestore"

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
const target = { ...fields, title: "Viagem", targetAmountCents: 100, initialAmountCents: 0, contributedAmountCents: 0, updatedAt: serverTimestamp() }
const payment = { ...fields, operationId: "x", amountCents: 10, goalId: "g", date: serverTimestamp() }

test("cadastro, meta e aporte válidos", async () => {
  await setDoc(doc(db, "users/alice"), {
    id: "alice", displayName: "Alice", email: "alice@example.org", createdAt: serverTimestamp()
  })
  await setDoc(goal, target)
  await recordPayment(db, "alice", { goalId: "g", operationId: "c", amountCents: 10 })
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
    const batch = writeBatch(db)
    batch.set(doc(db, "users/alice/contributions/x"), { ...payment, ...patch })
    batch.update(goal, { contributedAmountCents: 20, lastOperationId: "x", updatedAt: serverTimestamp() })
    await assertFails(batch.commit())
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
  assert.equal((await getDoc(doc(db, path))).data().contributedAmountCents, 29)
  assert.deepEqual((await getDoc(doc(db, entry))).data(), { goalId: "old", amount: 0.29, amountCents: 29 })
})

test("saldo e aporte só podem mudar juntos e pelo valor correto", async () => {
  const ref = doc(db, "users/alice/contributions/x")
  const change = { contributedAmountCents: 20, lastOperationId: "x", updatedAt: serverTimestamp() }
  await assertFails(setDoc(ref, payment))
  await assertFails(updateDoc(goal, change))
  await assertFails(updateDoc(goal, { ...change, lastOperationId: "c" }))
  await assertFails(writeBatch(db).set(ref, payment).update(goal, { ...change, contributedAmountCents: 21 }).commit())
  assert.equal((await getDoc(goal)).data().contributedAmountCents, 10)
})

test("concorrência e reenvio não perdem nem duplicam aportes", async () => {
  const pay = (operationId, amountCents) => recordPayment(db, "alice", { goalId: "g", operationId, amountCents })
  await Promise.all([pay("a", 11), pay("a", 11), pay("b", 12)])
  await pay("a", 11)
  await assert.rejects(pay("a", 13), /divergente/)
  assert.equal((await getDoc(goal)).data().contributedAmountCents, 33)
})

test("paginação usa o documento como desempate quando as datas coincidem", async () => {
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.firestore()
    const batch = writeBatch(admin)
    for (let i = 0; i < 43; i++) {
      batch.set(doc(admin, "users/bob/contributions/" + i), { date: new Date(0) })
    }
    await batch.commit()
  })
  const other = env.authenticatedContext("bob").firestore()
  const ids = []
  let cursor
  for (const expected of [21, 21, 3]) {
    const { docs } = await getDocs(historyPage(other, "bob", cursor))
    assert.equal(docs.length, expected)
    ids.push(...docs.slice(0, pageSize).map(d => d.id))
    cursor = docs[pageSize - 1]
  }
  assert.equal(new Set(ids).size, 43)
})

test("relatório inclui somente o intervalo solicitado e respeita o titular", async () => {
  const { reportQuery } = await import("../src/lib/contributions.ts")
  const start = new Date(2025, 11, 1)
  const end = new Date(2026, 0, 1)
  await env.withSecurityRulesDisabled(async context => {
    const admin = context.firestore()
    for (const [id, date] of [["start", start], ["end", end], ["before", new Date(+start - 1)]]) {
      await setDoc(doc(admin, "users/carol/contributions/" + id), { date })
    }
  })
  const own = env.authenticatedContext("carol").firestore()
  const result = await getDocs(reportQuery(own, "carol", start, end))
  assert.deepEqual(result.docs.map(d => d.id), ["start"])
  await assertFails(getDocs(reportQuery(db, "carol", start, end)))
})
