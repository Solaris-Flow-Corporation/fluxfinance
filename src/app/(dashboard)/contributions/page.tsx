"use client"

import * as React from "react"
import { onSnapshot, type QueryDocumentSnapshot } from "firebase/firestore"
import { Clock, Coins } from "lucide-react"
import { useFirestore, useUser } from "@/firebase"
import { historyPage, reversalQuery, pageSize, type HistoryEntry } from "@/lib/contributions"
import { formatContribution } from "@/lib/finance"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Reversal } from "@/components/dashboard/reversal"
import { useGoals } from "../shell"

export default function History() {
  const { user } = useUser()
  return user && <AccountHistory key={user.uid} uid={user.uid} />
}

function AccountHistory({ uid }: { uid: string }) {
  const db = useFirestore()
  const goals = useGoals()
  const titles = React.useMemo(() => new Map(goals.map(g => [g.id, g.title])), [goals])
  const archived = new Set(goals.filter(g => g.archived).map(g => g.id))
  const [cursors, setCursors] = React.useState<QueryDocumentSnapshot[]>([])
  const [docs, setDocs] = React.useState<QueryDocumentSnapshot[] | null>(null)
  const [failed, setFailed] = React.useState(false)
  const [month, setMonth] = React.useState("")
  const [reversed, setReversed] = React.useState<Set<string> | null>(null)

  function navigate(stack: QueryDocumentSnapshot[]) {
    setFailed(false)
    setDocs(null)
    setCursors(stack)
  }

  React.useEffect(() => {
    let stopLookup: (() => void) | undefined
    let generation = 0
    const stop = onSnapshot(historyPage(db, uid, cursors.at(-1), month), snapshot => {
      stopLookup?.()
      const current = ++generation
      setDocs(snapshot.docs)
      setReversed(null)
      const ids = snapshot.docs.slice(0, pageSize)
        .filter(d => (d.data().kind ?? "deposit") === "deposit").map(d => d.id)
      if (!ids.length) return
      stopLookup = onSnapshot(reversalQuery(db, uid, ids), { includeMetadataChanges: true }, result => {
        if (current !== generation || result.metadata.fromCache) return
        setReversed(new Set(result.docs.filter(d => d.data().kind === "reversal").map(d => d.data().originalId)))
      }, () => { if (current === generation) setFailed(true) })
    }, () => setFailed(true))
    return () => {
      generation++
      stopLookup?.()
      stop()
    }
  }, [db, uid, cursors, month])

  if (failed) return <Button onClick={() => navigate([])}>Falha ao carregar. Tentar novamente</Button>
  if (!docs) return <p role="status">Carregando movimentações…</p>
  const next = docs.length > pageSize ? docs[pageSize - 1] : undefined
  const contributions = docs.slice(0, pageSize).map(doc => ({ ...doc.data() as HistoryEntry, id: doc.id }))

  return (
    <div className="max-w-3xl mx-auto">
        <Card className="glass-morphism border-white/5 overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-white flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Histórico de movimentações
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Consulte aportes, retiradas e estornos.
            </CardDescription>
            <form className="flex flex-wrap items-end gap-2 pt-3" onSubmit={event => {
              event.preventDefault()
              setMonth(String(new FormData(event.currentTarget).get("month")))
              navigate([])
            }}>
              <label className="min-w-0 text-sm">Mês do histórico
                <input type="month" name="month" min="1000-01" max="9999-11" defaultValue={month}
                  pattern="(?!9999-12)[1-9][0-9]{3}-(0[1-9]|1[0-2])" placeholder="AAAA-MM"
                  className="block w-full rounded-md border bg-background p-2 [color-scheme:dark]" />
              </label>
              <Button type="submit">Filtrar</Button>
              <Button type="button" variant="outline" onClick={() => { setMonth(""); navigate([]) }}>Limpar</Button>
            </form>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {contributions && contributions.length > 0 ? (
              <div className="space-y-4">
                {contributions.map((c) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/5 hover:border-primary/20 transition-all group">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="h-10 w-10 rounded-full bg-accent/10 flex items-center justify-center group-hover:bg-accent/20 transition-colors">
                        <Coins className="h-5 w-5 text-accent" />
                      </div>
                      <div className="flex min-w-0 flex-col break-words">
                        <span className="text-sm font-bold text-white group-hover:text-primary transition-colors">
                          {titles.get(c.goalId) ?? "Meta removida"}
                        </span>
                        <span className="text-xs text-muted-foreground break-all">
                          {c.kind === "reversal" ? "Estorno · " + c.reason : c.kind === "withdrawal" ? "Retirada" : "Aporte"}
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <Badge variant="outline" className="text-[9px] px-1.5 h-4 bg-white/5 text-muted-foreground font-normal border-white/10">
                            {c.date?.toDate().toLocaleDateString("pt-BR")}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <div className="text-right pl-2">
                      <span className="text-sm font-bold text-accent">
                        {formatContribution(c)}
                      </span>
                      {reversed?.has(c.id) ? <p className="text-xs">Estornado</p> : reversed && !archived.has(c.goalId) && <Reversal entry={c} title={titles.get(c.goalId) ?? "Meta"}/>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-20 text-center flex flex-col items-center gap-3">
                <Coins className="h-12 w-12 text-muted-foreground/20" />
                <p className="text-sm text-muted-foreground">{month ? "Nenhuma movimentação neste mês." : "Nenhuma movimentação ainda."}</p>
              </div>
            )}
          </CardContent>
          <div className="flex justify-between px-6 pb-6">
            <Button disabled={!cursors.length} onClick={() => navigate(cursors.slice(0, -1))}>Anterior</Button>
            <Button disabled={!next} onClick={() => next && navigate([...cursors, next])}>Próxima</Button>
          </div>
        </Card>
    </div>
  )
}
