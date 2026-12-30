"use client"

import { useState } from "react"
import { useFirestore, useUser } from "@/firebase"
import { type HistoryEntry, recordPayment } from "@/lib/contributions"
import { explain } from "@/lib/operations"
import { formatContribution } from "@/lib/finance"
import { Button } from "@/components/ui/button"
import { Dialog, DialogHeader, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useToast } from "@/hooks/use-toast"

export function Reversal({ entry, title }: { entry: HistoryEntry & { id: string }; title: string }) {
  const db = useFirestore()
  const { user } = useUser()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  if (entry.kind && entry.kind !== "deposit" || !entry.amountCents) return null

  async function reverse() {
    if (!user || !entry.amountCents || busy) return
    setBusy(true)
    try {
      await recordPayment(db, user.uid, {
        goalId: entry.goalId, amountCents: entry.amountCents, kind: "reversal",
        operationId: "rev_" + entry.id, originalId: entry.id, reason: reason.trim()
      })
      setOpen(false)
      toast({ title: "Estorno confirmado", description: "O histórico mantém o aporte original." })
    } catch (err) {
      setError(err instanceof Error && err.message === "Operação divergente" ?
        "Este aporte já foi estornado." : explain(err))
    } finally { setBusy(false) }
  }

  return <>
    <button className="block ml-auto text-sm underline" onClick={() => { setOpen(true); setError("") }}>Estornar</button>
    <Dialog open={open} onOpenChange={v => { if (!busy) setOpen(v) }}>
      <DialogContent className="max-w-sm text-left">
        <DialogHeader>
          <DialogTitle>Estornar aporte</DialogTitle>
          <DialogDescription>{title} · {formatContribution(entry)}. O valor integral será descontado uma única vez.</DialogDescription>
        </DialogHeader>
        <label>Motivo do estorno<Input maxLength={120} value={reason} onChange={e => setReason(e.target.value)}/></label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy || reason.trim().length < 2} onClick={reverse}>Confirmar estorno</Button>
      </DialogContent>
    </Dialog>
  </>
}
