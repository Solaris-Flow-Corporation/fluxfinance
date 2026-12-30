
"use client"

import { formatMoney, parseCents, summarize, type Goal } from "@/lib/finance"
import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/hooks/use-toast"
import { useUser, useFirestore } from "@/firebase"
import { explain, submitOnce } from "@/lib/operations"
import { recordPayment } from "@/lib/contributions"

const formSchema = z.object({
  amount: z.string().min(1, "Valor é obrigatório"),
  goalId: z.string().min(1, "Selecione uma meta"),
})

interface AddContributionModalProps {
  goals: Goal[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
}

export function AddContributionModal({ goals, open, onOpenChange, showTrigger = true }: AddContributionModalProps) {
  const { user } = useUser()
  const firestore = useFirestore()
  const [internalOpen, setInternalOpen] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [withdraw, setWithdraw] = React.useState(false)
  const [review, setReview] = React.useState<{goalId: string; amountCents: number} | null>(null)
  const goal = goals.find(g => g.id === review?.goalId)
  const saving = React.useRef(false)
  const { toast } = useToast()

  const isOpen = open !== undefined ? open : internalOpen
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: "",
      goalId: "",
    },
  })

  // Limpa o formulário quando o modal é fechado
  React.useEffect(() => {
    if (!isOpen) {
      setWithdraw(false)
      setReview(null)
      form.reset()
    }
  }, [isOpen, form])

  function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user?.uid || !firestore || saving.current) return

    const amount = parseCents(values.amount)
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      form.setError("amount", { message: "Informe um valor positivo em reais, como 100 ou 100,50." })
      return
    }

    setReview({ goalId: values.goalId, amountCents: amount })
  }

  function confirm() {
    if (!review || !user || !goal || saving.current) return
    const payment = { ...review, kind: withdraw ? "withdrawal" as const : "deposit" as const }
    saving.current = true
    setIsSubmitting(true)
    submitOnce(user.uid, payment, operationId =>
      recordPayment(firestore, user.uid, { ...payment, operationId })
    ).then(() => {
      setIsOpen(false)
      toast({ title: withdraw ? "Retirada registrada!" : "Aporte registrado!" })
    }).catch(error => {
      toast({ variant: "destructive", title: "Não foi possível salvar", description: explain(error) })
    }).finally(() => {
      saving.current = false
      setIsSubmitting(false)
    })
  }

  let balance: number | undefined
  if (goal) {
    try { balance = summarize([goal]).saved } catch { balance = undefined }
  }
  const next = review && balance !== undefined ? balance + (withdraw ? -1 : 1) * review.amountCents : NaN
  const valid = Number.isSafeInteger(next) && next >= 0

  return (
    <Dialog open={isOpen} onOpenChange={open => { if (!saving.current) setIsOpen(open) }}>
      {showTrigger && (
        <DialogTrigger asChild>
          <Button className="bg-accent text-accent-foreground hover:bg-accent/90">
            Novo Aporte
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[400px] glass-morphism border-white/10 text-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-headline font-bold">{review ? "Confirme a movimentação" : "Movimentar meta"}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Confira o valor em reais antes de confirmar.
          </DialogDescription>
        </DialogHeader>

        {review ? (
          <div className="space-y-4">
            <p className="break-words">{goal?.title ?? "Meta indisponível"}</p>
            <p className="text-xl font-bold">{withdraw ? "Retirada" : "Aporte"} de {formatMoney(review.amountCents)}</p>
            {valid ? <p>Saldo após a operação: {formatMoney(next)}</p> :
              <p role="alert">{next < 0 ? "Saldo insuficiente." : "Confira a meta e o limite do saldo."}</p>}
            <div className="flex gap-3">
              <Button disabled={isSubmitting} variant="outline" onClick={() => setReview(null)}>Voltar</Button>
              <Button disabled={!valid || isSubmitting} onClick={confirm}>
                {isSubmitting ? "Salvando…" : withdraw ? "Confirmar retirada" : "Confirmar aporte"}
              </Button>
            </div>
          </div>
        ) : <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
            <div className="flex gap-2">
              <Button type="button" aria-pressed={!withdraw} variant={withdraw ? "outline" : "default"} onClick={() => setWithdraw(false)}>Aporte</Button>
              <Button type="button" aria-pressed={withdraw} variant={withdraw ? "default" : "outline"} onClick={() => setWithdraw(true)}>Retirada</Button>
            </div>
            <FormField
              control={form.control}
              name="goalId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Escolha a Meta</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="bg-white/5 border-white/10">
                        <SelectValue placeholder={goals.length > 0 ? "Selecione uma meta" : "Nenhuma meta criada"} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="bg-popover border-white/10">
                      {goals.map(goal => (
                        <SelectItem key={goal.id} value={goal.id}>{goal.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valor (R$)</FormLabel>
                  <FormControl>
                    <Input 
                      {...field} 
                      inputMode="decimal" placeholder="Ex.: 100,50"
                      className="bg-white/5 border-white/10" 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 mt-4" disabled={isSubmitting || goals.length === 0}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : "Revisar valor"}
            </Button>
          </form>
        </Form>}
      </DialogContent>
    </Dialog>
  )
}
