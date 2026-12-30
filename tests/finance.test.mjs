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
