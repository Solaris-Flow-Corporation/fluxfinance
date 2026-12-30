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
const db = env.authenticatedContext("alice", { email: "alice@example.org", email_verified: true }).firestore()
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
  for (const context of [env.unauthenticatedContext(), env.authenticatedContext("bob", {email_verified:true})]) {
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
  const other = env.authenticatedContext("bob", {email_verified:true}).firestore()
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
  const own = env.authenticatedContext("carol", {email_verified:true}).firestore()
  const result = await getDocs(reportQuery(own, "carol", start, end))
  assert.deepEqual(result.docs.map(d => d.id), ["start"])
  await assertFails(getDocs(reportQuery(db, "carol", start, end)))
})

test("recupera perfil incompleto e remove cópias antigas dos campos do Auth", async () => {
  const { ensureProfile } = await import("../src/lib/operations.ts")
  const fresh = env.authenticatedContext("new-user", {email_verified:true}).firestore()
  await ensureProfile(fresh, "new-user")
  await ensureProfile(fresh, "new-user")
  assert.equal((await getDoc(doc(fresh,"users/new-user"))).data().id, "new-user")
  await ensureProfile(db,"alice")
  const ref = doc(db,"users/alice")
  assert.equal((await getDoc(ref)).data().email, undefined)
  await assertFails(updateDoc(ref,{id:"bob"}))
})

test("criação idempotente, edição restrita, arquivamento e reativação", async () => {
  const { createGoal } = await import("../src/lib/operations.ts")
  const data = {title:"Plano",initialAmountCents:500,targetAmountCents:900}
  const ref = doc(db,"users/alice/goals/plan")
  await createGoal(db,"alice","plan",data)
  await createGoal(db,"alice","plan",data)
  await assert.rejects(createGoal(db,"alice","plan",{...data,title:"Outro"}))
  await updateDoc(ref,{title:"Viagem",targetAmountCents:901,updatedAt:serverTimestamp()})
  for (const patch of [{initialAmountCents:0},{archived:"sim"},{targetAmountCents:0},{title:" "},{contributedAmountCents:20}]) {
    await assertFails(updateDoc(ref,{...patch,updatedAt:serverTimestamp()}))
  }
  await updateDoc(ref,{archived:true,updatedAt:serverTimestamp()})
  const entry = {goalId:"plan",operationId:"arch",amountCents:100}
  await assert.rejects(recordPayment(db,"alice",entry),{code:"permission-denied"})
  await updateDoc(ref,{archived:false,updatedAt:serverTimestamp()})
  await recordPayment(db,"alice",entry)
  assert.equal((await getDoc(ref)).data().contributedAmountCents,100)
})

test("estorno integral único com motivo obrigatório, seguido de retirada do saldo inicial", async () => {
  const ref = doc(db,"users/alice/goals/reverse")
  await setDoc(ref,{...target,initialAmountCents:500})
  const payment = {goalId:"reverse",amountCents:125,operationId:"original"}
  await recordPayment(db,"alice",payment)
  const undo = {...payment,kind:"reversal",operationId:"rev_original",originalId:"original",reason:"Duplicado"}
  for (const patch of [{amountCents:100},{goalId:"g"},{reason:" "},{originalId:"other"},{operationId:"rev_other"}]) {
    await assert.rejects(recordPayment(db,"alice",{...undo,...patch}),{code:"permission-denied"})
  }
  await Promise.all([recordPayment(db,"alice",undo),recordPayment(db,"alice",undo)])
  assert.equal((await getDoc(ref)).data().contributedAmountCents,0)
  assert.equal((await getDoc(doc(db,"users/alice/contributions/original"))).data().amountCents,125)
  const withdrawal = {...payment,operationId:"draw",kind:"withdrawal",amountCents:500}
  await recordPayment(db,"alice",withdrawal)
  await assert.rejects(recordPayment(db,"alice",{...withdrawal,operationId:"overflow",amountCents:1}),{code:"permission-denied"})
  assert.equal((await getDoc(ref)).data().contributedAmountCents,-500)
  assert.equal((await getDoc(doc(db,"users/alice/contributions/overflow"))).exists(),false)
})

test("retiradas concorrentes não podem gastar o mesmo saldo duas vezes", async () => {
  const ref = doc(db,"users/alice/goals/race")
  await setDoc(ref,{...target,initialAmountCents:100})
  const results = await Promise.allSettled(["first","second"].map(operationId =>
    recordPayment(db,"alice",{goalId:"race",amountCents:75,kind:"withdrawal",operationId})))
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1)
  assert.equal((await getDoc(ref)).data().contributedAmountCents,-75)
})

test("exige verificação e bloqueia acesso durante exclusão", async () => {
  const unverified = env.authenticatedContext("alice", { email_verified: false }).firestore()
  await assertFails(getDoc(doc(unverified, "users/alice/goals/g")))
  await assertFails(setDoc(doc(db, "_limits/alice"), { insights: 0 }))
  await assertFails(setDoc(doc(db, "_deletions/alice"), { pending: false }))
  await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), "_deletions/alice"), { pending:true }))
  await assertFails(getDoc(goal))
  await assertFails(setDoc(doc(db, "users/alice/goals/blocked"), target))
})

test("limite distribuído admite apenas um pedido simultâneo por conta e recurso", async () => {
  const { initializeApp, deleteApp } = await import("firebase-admin/app")
  const { getFirestore } = await import("firebase-admin/firestore")
  const { reserve } = await import("../src/server/controls.ts")
  const apps = ["one","two"].map(name => initializeApp({ projectId },name))
  try {
    const [a,b] = apps.map(app => getFirestore(app))
    const results = await Promise.all([reserve(a,"a","events"), reserve(b,"a","events")])
    assert.deepEqual(results.sort(), [false,true])
    assert.equal(await reserve(b,"b","events"), true)
    assert.equal(await reserve(a,"a","insights"), true)
  } finally { await Promise.all(apps.map(app => deleteApp(app))) }
})
