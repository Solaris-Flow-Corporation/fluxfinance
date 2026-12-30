import test from "node:test"
import assert from "node:assert/strict"
import { formatMoney, maskMoney, parseCents, readCents, summarize } from "../src/lib/finance.ts"

test("formatação e entrada em centavos sem ponto flutuante", () => {
  assert.equal(formatMoney(123456), "R$ 1.234,56")
  for (const n of [0, 1, 100, 1000000, Number.MAX_SAFE_INTEGER]) {
    assert.equal(parseCents(maskMoney(String(n))), n)
  }
  for (const invalid of ["-1,00", "1,001", "90.071.992.547.409,92", ""]) {
    assert.ok(Number.isNaN(parseCents(invalid)))
  }
})

test("meta de 80 centavos concluída com 70 + 10, sem duplicar campos migrados", () => {
  const goals = [
    { id: "a", initialAmount: 0.7, targetAmount: 0.8 },
    { id: "b", initialAmountCents: 0, targetAmountCents: 100 }
  ]
  const totals = summarize(goals, [
    { goalId: "a", amount: 0.1, amountCents: 10 },
    { goalId: "b", amount: 0.29 },
    { goalId: "b", amountCents: 20 }
  ])
  assert.equal(totals.saved, 129)
  assert.equal(totals.target, 180)
  assert.equal(totals.active, 1)
  assert.equal(totals.rows[0].isCompleted, true)
  assert.equal(totals.rows[1].currentAmount, 49)
})

test("rejeita dados inválidos e estouro de saldo", () => {
  for (const n of [0, -1, 1.1, Infinity, null, "20"]) assert.throws(() => readCents(n, 1))
  assert.throws(() => readCents(undefined, 0.001))
  assert.throws(() => summarize([], [Number.MAX_SAFE_INTEGER, 1].map(amountCents => ({ goalId: "a", amountCents }))))
})

test("histórico informa registros inválidos sem apresentá-los como saldo zero", async () => {
  const { formatContribution } = await import("../src/lib/finance.ts")
  assert.equal(formatContribution({ amount: -1 }), "Valor inválido")
  assert.equal(formatContribution({ amountCents: 101 }), "+ R$ 1,01")
})

test("dashboard consolidado independe da página de aportes e conta só metas em andamento", () => {
  const totals = summarize([
    { id: "a", initialAmountCents: 10, contributedAmountCents: 90, targetAmountCents: 100 },
    { id: "b", initialAmountCents: 1, contributedAmountCents: 49, targetAmountCents: 100 }
  ])
  assert.equal(totals.saved, 150)
  assert.equal(totals.active, 1)
  assert.equal(totals.target, 200)
  assert.throws(() => summarize([{ id: "old", initialAmountCents: 0, targetAmountCents: 200 }]))
})

test("digitação e colagem em reais preservam o valor e rejeitam sinais e formatos inválidos", () => {
  for (const [input, cents] of [["R$ 100",10000],["100,5",10050],["1.234,56",123456],["0,01",1],["  R$ 5,20 ",520]]) {
    assert.equal(parseCents(input), cents)
  }
  for (const input of ["-50,00","R$ -100","1,999","12.34","12 reais","1e3","1,000.00",""]) {
    assert.ok(Number.isNaN(parseCents(input)))
  }
})

test("totais descontam retiradas e estornos, preservando o saldo arquivado", () => {
  const goals = [{ id:"g", initialAmountCents: 500, targetAmountCents: 600, archived:true }]
  const entries = [{goalId:"g",amountCents:100},{goalId:"g",amountCents:100,kind:"reversal"},
    {goalId:"g",amountCents:400,kind:"withdrawal"}]
  const summary = summarize(goals, entries)
  assert.equal(summary.saved,100)
  assert.equal(summary.target,0)
  assert.equal(summary.active,0)
  assert.equal(summarize([{...goals[0],contributedAmountCents:-400}]).saved,100)
  assert.throws(() => summarize([{...goals[0],contributedAmountCents:-501}]))
})

test("reenvio após falha usa o mesmo ID por conta e libera nova operação após confirmação", async () => {
  const { submitOnce } = await import("../src/lib/operations.ts")
  const storage = new Map()
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem:k=>storage.delete(k)
  }})
  const ids = []
  const send = async id => { ids.push(id) }
  const intent = { goalId:"g",amountCents:200 }
  try {
    await assert.rejects(submitOnce("alice",intent,async id => { ids.push(id); throw Error("offline") }))
    await submitOnce("bob",intent,send)
    await submitOnce("alice",intent,send)
    await submitOnce("alice",intent,send)
    assert.equal(ids[0],ids[2])
    assert.notEqual(ids[0],ids[1])
    assert.notEqual(ids[0],ids[3])
    assert.equal(storage.size,0)
  } finally { delete globalThis.localStorage }
})
