
"use client"

import { maskMoney, parseCents } from "@/lib/finance"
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
import { recordPayment, type Payment } from "@/lib/contributions"
import type { Goal } from "@/lib/finance"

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
  const pending = React.useRef<Payment | null>(null)
  const saving = React.useRef(false)
  const { toast } = useToast()

  const isOpen = open !== undefined ? open : internalOpen
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: "0,00",
      goalId: "",
    },
  })

  // Limpa o formulário quando o modal é fechado
  React.useEffect(() => {
    if (!isOpen) {
      form.reset()
    }
  }, [isOpen, form])

  function onSubmit(values: z.infer<typeof formSchema>) {
    if (!user?.uid || !firestore || saving.current) return

    const amount = parseCents(values.amount)
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      form.setError("amount", { message: "Informe um valor positivo dentro do limite" })
      return
    }

    const { goalId } = values
    if (pending.current?.goalId !== goalId || pending.current.amountCents !== amount) {
      pending.current = { goalId, amountCents: amount, operationId: crypto.randomUUID() }
    }
    saving.current = true
    setIsSubmitting(true)
    recordPayment(firestore, user.uid, pending.current).then(() => {
      pending.current = null
      setIsOpen(false)
      toast({ title: "Aporte registrado!", description: "Seu progresso foi atualizado." })
    }).catch(error => {
      toast({
        variant: "destructive",
        title: "Não foi possível salvar",
        description: error instanceof RangeError ? error.message : error?.code === "permission-denied"
          ? "Verifique os dados e as permissões da sua conta."
          : "Confira sua conexão e tente novamente.",
      })
    }).finally(() => {
      saving.current = false
      setIsSubmitting(false)
    })
  }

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
          <DialogTitle className="text-xl font-headline font-bold">Adicionar Valor</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Quanto você deseja somar à sua meta hoje?
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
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
                  <FormLabel>Valor do Aporte (R$)</FormLabel>
                  <FormControl>
                    <Input 
                      {...field} 
                      onChange={(e) => field.onChange(maskMoney(e.target.value))}
                      className="bg-white/5 border-white/10" 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full bg-accent text-accent-foreground hover:bg-accent/90 mt-4" disabled={isSubmitting || goals.length === 0}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : "Somar à Meta"}
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
