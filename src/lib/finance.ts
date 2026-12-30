export type Goal = {
  id: string
  title: string
  contributedAmountCents?: number
  createdAt?: unknown
  targetAmount?: number
  initialAmount?: number
  targetAmountCents?: number
  initialAmountCents?: number
}

export type Contribution = {
  goalId: string
  amount?: number
  amountCents?: number
}

export function maskMoney(input: string) {
  if (input.length > 30) return input
  const digits = input.replace(/\D/g, "").padStart(3, "0")
  const whole = digits.slice(0, -2).replace(/^0+(?=\d)/, "")
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "," + digits.slice(-2)
}

export function parseCents(input: string) {
  if (!/^(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2}$/.test(input)) return NaN
  const cents = Number(input.replace(/[.,]/g, ""))
  return Number.isSafeInteger(cents) ? cents : NaN
}

export function formatMoney(cents: number) {
  return "R$ " + maskMoney(String(checked(cents)))
}

function checked(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Saldo inválido")
  return value
}

// Legacy documents store reais. Never add both versions of the same field.
export function readCents(cents: unknown, legacy: unknown, allowZero = false) {
  let value = cents
  if (value === undefined && typeof legacy === "number" && legacy >= 0) {
    const rounded = Math.round(legacy * 100)
    if (rounded / 100 === legacy) value = rounded
  }
  if (typeof value !== "number" || (!allowZero && value === 0)) {
    throw new RangeError("Valor financeiro inválido")
  }
  return checked(value)
}

export function formatContribution(entry: Contribution) {
  try {
    return "+ " + formatMoney(readCents(entry.amountCents, entry.amount))
  } catch (error) {
    if (error instanceof RangeError) return "Valor inválido"
    throw error
  }
}

export function summarize(goals: Goal[], contributions?: Contribution[]) {
  const amounts = new Map<string, number>()
  let saved = 0
  let target = 0
  for (const c of contributions ?? []) {
    const amount = readCents(c.amountCents, c.amount)
    saved = checked(saved + amount)
    amounts.set(c.goalId, checked((amounts.get(c.goalId) ?? 0) + amount))
  }
  const rows = goals.map(goal => {
    const initial = readCents(goal.initialAmountCents, goal.initialAmount, true)
    const targetAmount = readCents(goal.targetAmountCents, goal.targetAmount)
    const contributed = contributions
      ? amounts.get(goal.id) ?? 0
      : readCents(goal.contributedAmountCents, undefined, true)
    const currentAmount = checked(initial + contributed)
    if (!contributions) saved = checked(saved + contributed)
    saved = checked(saved + initial)
    target = checked(target + targetAmount)
    const isCompleted = currentAmount >= targetAmount
    return { ...goal, currentAmount, targetAmount, isCompleted }
  })
  return { rows, saved, target, active: rows.filter(row => !row.isCompleted).length }
}
