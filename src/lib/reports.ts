export type Deposit = { outflow?: boolean; goalId: string; cents: number; date: Date }
export type Target = { archived?: boolean; id: string; currentAmount: number; targetAmount: number }

function safe(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Valor inválido")
  return value
}

export function monthStart(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1)
}

function monthIndex(date: Date) {
  return date.getFullYear() * 12 + date.getMonth()
}

// Fit exponential smoothing to completed months by one-step absolute error.
export function forecast(series: number[]) {
  if (series.length < 3 || series.filter(n => n > 0).length < 2) return null
  let best = Infinity
  let estimate = 0
  for (const alpha of [0.2, 0.4, 0.6, 0.8]) {
    let level = series[0]
    let error = 0
    for (const n of series.slice(1)) {
      error += Math.abs(n - level)
      level += alpha * (n - level)
    }
    if (error < best) {
      best = error
      estimate = Math.round(level)
    }
  }
  return estimate || null
}

export function report(now: Date, months: number, goals: Target[], deposits: Deposit[], selected = "") {
  if (![3, 6, 12].includes(months)) throw new RangeError("Período inválido")
  const start = monthStart(now, -months)
  const rows = Array.from({ length: months + 1 }, (_, i) => ({
    date: monthStart(start, i), sum: 0, count: 0, outflow: 0
  }))
  const totals = new Map<string, number>()
  for (const d of deposits) {
    if (selected && selected !== d.goalId) continue
    if (!Number.isFinite(d.date.getTime())) throw new RangeError("Data inválida")
    if (d.date < start || d.date > now) continue
    const row = rows[monthIndex(d.date) - monthIndex(start)]
    const value = safe(d.cents)
    if (d.outflow) row.outflow = safe(row.outflow + value)
    row.sum += d.outflow ? -value : value
    if (!Number.isSafeInteger(row.sum)) throw new RangeError("Total inválido")
    row.count++
    const subtotal = (totals.get(d.goalId) ?? 0) + (d.outflow ? -value : value)
    if (!Number.isSafeInteger(subtotal)) throw new RangeError("Total inválido")
    totals.set(d.goalId, subtotal)
  }
  const closed = rows.slice(0, months).map(row => row.sum)
  const active = closed.filter(n => n > 0).length
  const total = rows.reduce((sum, row) => {
    const next = sum + row.sum
    if (!Number.isSafeInteger(next)) throw new RangeError("Total inválido")
    return next
  }, 0)
  const plans = goals.filter(g => !g.archived && (!selected || g.id === selected)).map(g => ({
    id: g.id,
    remaining: Math.max(0, safe(g.targetAmount) - safe(g.currentAmount)),
    contributed: totals.get(g.id) ?? 0
  }))
  const remaining = plans.reduce((sum, plan) => safe(sum + plan.remaining), 0)
  const pace = closed.some(n => n < 0) ? null : forecast(closed)
  const duration = pace && remaining ? Math.ceil(remaining / pace) : null
  const trend = closed[months - 1] - closed[months - 2]
  const signals = {
    trend: trend > 0 ? "alta" : trend < 0 ? "queda" : "estável",
    frequency: active === 0 ? "sem aportes" : active === months ? "regular" : "intermitente",
    progress: !plans.length ? "sem metas" : remaining ? "em andamento" : "concluída"
  } as const
  return { rows, total, active, remaining, pace, duration, plans, signals,
    average: Math.round((total - rows[months].sum) / months) }
}

export function monthlyPlan(remaining: number, months: number) {
  if (!Number.isInteger(months) || months < 1 || months > 120) throw new RangeError("Prazo inválido")
  return Math.ceil(safe(remaining) / months)
}

export function reportCsv(rows: ReturnType<typeof report>["rows"]) {
  const data = rows.map(({date, count, sum}) => [
    date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0"), count,
    (sum < 0 ? "-" : "") + Math.floor(Math.abs(sum) / 100) + "," + String(Math.abs(sum) % 100).padStart(2, "0")
  ].join(";"))
  return "\uFEFFMês;Movimentações;Total líquido (R$)\r\n" + data.join("\r\n")
}
