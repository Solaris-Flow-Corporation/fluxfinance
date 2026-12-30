"use client"

import { useState } from "react"
import { doc, runTransaction, serverTimestamp } from "firebase/firestore"
import { useUser, useFirestore } from "@/firebase"
import { type Goal, parseCents, maskMoney } from "@/lib/finance"
import { explain, OperationError } from "@/lib/operations"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"

export function GoalActions({ goal }: { goal: Goal & {targetAmount: number} }) {
  const { user } = useUser()
  const db = useFirestore()
  const [mode, setMode] = useState<"edit" | "archive" | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const action = goal.archived ? "Reativar" : "Arquivar"

  async function submit(form: FormData) {
    if (!user || busy) return
    const title = String(form.get("title") ?? "").trim()
    const target = parseCents(String(form.get("target") ?? ""))
    if (mode === "edit" && (title.length < 2 || !Number.isSafeInteger(target) || target <= 0)) {
      return setError("Informe o nome e um valor positivo em reais.")
    }
    const ref = doc(db, "users", user.uid, "goals", goal.id)
    setBusy(true)
    try {
      await runTransaction(db, async tx => {
        const current = (await tx.get(ref)).data()
        if (!current || !!current.archived !== !!goal.archived || current.title !== goal.title || current.targetAmountCents !== goal.targetAmount) throw new OperationError("A meta foi alterada. Abra novamente.")
        const patch = mode === "edit" ? { title, targetAmountCents: target } : { archived: !goal.archived }
        tx.update(ref, { ...patch, updatedAt: serverTimestamp() })
      })
      setMode(null)
    } catch (err) { setError(explain(err)) }
    finally { setBusy(false) }
  }

  return <div className="flex gap-2 flex-wrap">
    {!goal.archived && <Button size="sm" variant="outline" onClick={() => { setError(""); setMode("edit") }}>Editar meta</Button>}
    <Button size="sm" variant="ghost" onClick={() => { setError(""); setMode("archive") }}>{action}</Button>
    <Dialog open={!!mode} onOpenChange={open => { if (!open && !busy) setMode(null) }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "Editar meta" : action + " meta"}</DialogTitle>
          <DialogDescription className="break-words">{goal.title} · O saldo e o histórico serão preservados.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); void submit(new FormData(e.currentTarget)) }}>
          {mode === "edit" ? <>
            <label className="block">Nome<Input name="title" maxLength={120} defaultValue={goal.title}/></label>
            <label className="block">Objetivo (R$)<Input name="target" inputMode="decimal" defaultValue={maskMoney(String(goal.targetAmount))}/></label>
          </> : <p>{goal.archived ? "A meta voltará a aceitar movimentações." : "Reative a meta para voltar a movimentá-la."}</p>}
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy}>{busy ? "Salvando…" : mode === "edit" ? "Salvar meta" : "Confirmar"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  </div>
}
