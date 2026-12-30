export type Goal = {
  id: string
  title: string
  archived?: boolean
  contributedAmountCents?: number
  createdAt?: unknown
  targetAmount?: number
  initialAmount?: number
  targetAmountCents?: number
  initialAmountCents?: number
}

export type Contribution = {
  kind?: "deposit" | "withdrawal" | "reversal"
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
  // Read typed and pasted amounts as reais. Never silently remove signs or extra decimals.
  const match = /^(?:R\$\s*)?(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(input.trim())
  if (!match || input.length > 40) return NaN
  const cents = Number(match[1].replaceAll(".", "") + (match[2] ?? "").padEnd(2, "0"))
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

export function movement(entry: Contribution) {
  const amount = readCents(entry.amountCents, entry.amount)
  if (entry.kind === "withdrawal" || entry.kind === "reversal") return -amount
  if (entry.kind && entry.kind !== "deposit") throw new RangeError("Movimento inválido")
  return amount
}

export function formatContribution(entry: Contribution) {
  try {
    const delta = movement(entry)
    return (delta < 0 ? "− " : "+ ") + formatMoney(Math.abs(delta))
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
    const total = (amounts.get(c.goalId) ?? 0) + movement(c)
    if (!Number.isSafeInteger(total)) throw new RangeError("Saldo inválido")
    amounts.set(c.goalId, total)
  }
  const rows = goals.map(goal => {
    const initial = readCents(goal.initialAmountCents, goal.initialAmount, true)
    const targetAmount = readCents(goal.targetAmountCents, goal.targetAmount)
    const contributed = contributions
      ? amounts.get(goal.id) ?? 0
      : goal.contributedAmountCents
    if (typeof contributed !== "number" || !Number.isSafeInteger(contributed)) throw new RangeError("Saldo inválido")
    const currentAmount = checked(initial + contributed)
    saved = checked(saved + currentAmount)
    if (!goal.archived) target = checked(target + targetAmount)
    const isCompleted = currentAmount >= targetAmount
    return { ...goal, currentAmount, targetAmount, isCompleted }
  })
  return { rows, saved, target, active: rows.filter(row => !row.archived && !row.isCompleted).length }
}
