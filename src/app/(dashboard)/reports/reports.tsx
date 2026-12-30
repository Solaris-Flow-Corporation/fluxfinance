"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, Download, Printer, Sparkles } from "lucide-react"
import { useFirestore, useUser } from "@/firebase"
import { formatMoney, movement, summarize } from "@/lib/finance"
import { monthlyPlan, monthStart, report, reportCsv, type Deposit } from "@/lib/reports"
import { reportQuery } from "@/lib/contributions"
import { onSnapshot } from "firebase/firestore"
import { guidance, type Indicators } from "@/ai/goal-insights"
import { useGoals } from "../shell"

const signed = (n: number) => (n < 0 ? "− " : "") + formatMoney(Math.abs(n))
const month = (date: Date) => date.toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
const panel = "rounded-2xl border border-white/10 bg-card p-5 space-y-4"
const field = "block mt-1 bg-black text-white border border-white/20 rounded-lg p-3 w-full"
const action = "inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm"

function Advice({ signals, enabled }: { signals: Indicators; enabled: boolean }) {
  const { user } = useUser()
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function generate() {
    if (!user || busy) return
    setBusy(true)
    setError("")
    try {
      const token = await user.getIdToken()
      const response = await fetch("/api/insights", {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(signals)
      })
      if (response.status === 429) return setError("Aguarde um minuto antes de pedir outra análise.")
      if (!response.ok) throw new Error()
      setMessage((await response.json()).message)
    } catch {
      setError("Gemini indisponível. A análise local continua disponível.")
    } finally {
      setBusy(false)
    }
  }

  return <section className={panel}>
    <h2 className="flex gap-2 items-center font-semibold"><Sparkles className="text-primary" size={18} />Seu padrão de aportes</h2>
    <p>{guidance(signals)}</p>
    {message && <p role="status" className="border-l-2 border-primary pl-3"><strong>Gemini · </strong>{message}</p>}
    {enabled && !message && <div className="space-y-3 print:hidden">
      <p className="text-sm text-muted-foreground">Ao solicitar, você envia ao Gemini apenas a tendência, a frequência e o estado da meta. A resposta pode conter erros.</p>
      <button className={action} disabled={busy} onClick={generate}>{busy ? "Analisando…" : "Pedir análise ao Gemini"}</button>
      {error && <p role="alert">{error}</p>}
    </div>}
  </section>
}

export function Reports({ enabled }: { enabled: boolean }) {
  const goals = useGoals()
  const { user } = useUser()
  const db = useFirestore()
  const [period, setPeriod] = useState(6)
  const [selected, setSelected] = useState("")
  const [deadline, setDeadline] = useState(12)
  const [snapshot, setSnapshot] = useState<{ now: Date; entries: Deposit[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const uid = user?.uid
  useEffect(() => {
    if (!uid) return
    setFailed(false)
    setSnapshot(null)
    const now = new Date()
    const nextMonth = monthStart(now, 1)
    const query = reportQuery(db, uid, monthStart(now, -period), nextMonth)
    // A cached subset of history must never be presented as a complete report.
    const unsubscribe = onSnapshot(query, { includeMetadataChanges: true }, result => {
      if (result.metadata.fromCache) {
        setSnapshot(null)
        return
      }
      try {
        const entries = result.docs.map(doc => {
          const d = doc.data({ serverTimestamps: "estimate" })
          const delta = movement({ goalId: d.goalId, kind: d.kind, amountCents: d.amountCents, amount: d.amount })
          return { date: d.date.toDate(), cents: Math.abs(delta), outflow: delta < 0, goalId: d.goalId }
        })
        setSnapshot({ now: new Date(), entries })
        setFailed(false)
      } catch { setFailed(true) }
    }, () => setFailed(true))
    const timer = window.setInterval(() => {
      if (Date.now() >= nextMonth.getTime()) setRetry(n => n + 1)
    }, 60000)
    return () => {
      window.clearInterval(timer)
      unsubscribe()
    }
  }, [db, uid, period, retry])

  const stats = useMemo(() => {
    if (!snapshot) return null
    try {
      return report(snapshot.now, period, summarize(goals).rows, snapshot.entries, selected)
    } catch { return null }
  }, [goals, snapshot, period, selected])
  const titles = useMemo(() => new Map(goals.map(g => [g.id, g.title])), [goals])
  const peak = Math.max(1, ...(stats?.rows.map(r => Math.abs(r.sum)) ?? []))

  function download() {
    if (!stats) return
    const url = URL.createObjectURL(new Blob([reportCsv(stats.rows)], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "flux-aportes.csv"
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return <div className="report mx-auto max-w-3xl space-y-5">
    <Link href="/" className="inline-flex items-center gap-2 text-sm text-primary print:hidden"><ArrowLeft size={16}/>Minhas metas</Link>
    <div className="flex flex-wrap gap-3 items-center justify-between">
      <h1 className="text-2xl font-bold">Relatório de aportes</h1>
      {stats && !failed && <div className="flex gap-2 print:hidden">
        <button className={action} onClick={download}><Download size={16}/>CSV</button>
        <button className={action} onClick={() => window.print()}><Printer size={16}/>Imprimir / PDF</button>
      </div>}
    </div>
    <div className="grid sm:grid-cols-2 gap-3 text-sm print:hidden">
      <label>Meta<select className={field} value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">Todas as metas</option>
        {goals.map(g => <option key={g.id} value={g.id}>{g.title}{g.archived ? " (arquivada)" : ""}</option>)}
      </select></label>
      <label>Período<select className={field} value={period} onChange={e => { setSnapshot(null); setPeriod(Number(e.target.value)) }}>
        {[3,6,12].map(n => <option value={n} key={n}>{n} meses completos + atual</option>)}
      </select></label>
    </div>
    {failed || (snapshot && !stats) ? <div role="alert">Não foi possível calcular o relatório. Confira a conexão e os registros. <button className={action} onClick={() => setRetry(n => n + 1)}>Tentar novamente</button></div>
    : !stats || !snapshot ? <p role="status">Aguardando dados atualizados do Firestore…</p> : <>
      <p className="hidden print:block">{titles.get(selected) ?? "Todas as metas"} · {month(stats.rows[0].date)} a {month(snapshot.now)}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ["Total líquido com o mês atual", signed(stats.total)],
          ["Média dos meses completos", signed(stats.average)],
          ["Meses com saldo mensal positivo", stats.active + " de " + period]
        ].map(([label, value]) => <div key={label} className={panel}>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-xl font-bold break-words">{value}</p>
        </div>)}
      </div>
      <section className={panel}>
        <h2 className="font-semibold">Evolução mensal</h2>
        {!stats.rows.some(row => row.count) && <p>Nenhum aporte no período selecionado.</p>}
        {stats.rows.map((r, i) => <div key={i} className="flex items-center gap-3 text-sm tabular-nums">
          <span className="w-24 shrink-0">{month(r.date)}{i === period && "*"}</span>
          <div aria-hidden className="flex-1 bg-white/10 rounded-full"><div className="h-2 bg-primary rounded-full" style={{width: Math.abs(r.sum) / peak * 100 + "%"}} /></div>
          <span className="text-right">{signed(r.sum)}</span>
        </div>)}
        <p className="text-xs text-muted-foreground">* Mês em andamento. Totais líquidos descontam retiradas e estornos. A média inclui meses sem aportes e exclui o mês atual.</p>
      </section>
      {stats.plans.length > 0 && <section className={panel}>
        <h2 className="font-semibold">Planejamento por meta</h2>
        <label className="flex items-center gap-3 text-sm print:hidden">Prazo a partir do próximo mês
          <select className={field + " max-w-32"} value={deadline} onChange={e => setDeadline(Number(e.target.value))}>
            {[3,6,12,18,24,36,48,60].map(n => <option key={n} value={n}>{n} meses</option>)}
          </select>
        </label>
        {stats.plans.map(plan => <div key={plan.id} className="border-t border-white/10 pt-3 space-y-1">
          <h3 className="font-medium break-words">{titles.get(plan.id)}</h3>
          <p className="text-sm text-muted-foreground">Movimento líquido · {signed(plan.contributed)}</p>
          <p className="text-primary font-semibold">{plan.remaining ? "Faltam " + formatMoney(plan.remaining) + " · " + formatMoney(monthlyPlan(plan.remaining, deadline)) + "/mês em " + deadline + " meses" : "Meta atingida"}</p>
        </div>)}
        {stats.remaining > 0 && <div className="rounded-xl bg-primary/10 p-4 space-y-2">
          <h3 className="font-semibold">Projeção pelo histórico</h3>
          {stats.pace && stats.duration ? <>
            <p>{formatMoney(stats.pace)}/mês · {stats.duration > 1200 ? "mais de 100 anos" : "conclusão estimada em " + month(monthStart(snapshot.now, stats.duration))}</p>
            <p className="text-xs text-muted-foreground">Estimativa por suavização exponencial dos meses completos. Supõe que os próximos aportes serão direcionados ao saldo restante, sem rendimentos.</p>
          </> : <p>A previsão exige dois meses completos positivos e nenhum mês encerrado negativo.</p>}
        </div>}
      </section>}
      {stats.plans.length > 0 && <Advice key={JSON.stringify([selected,period,stats.signals])} signals={stats.signals} enabled={enabled} />}
    </>}
  </div>
}
