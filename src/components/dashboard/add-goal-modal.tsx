
"use client"

import { parseCents } from "@/lib/finance"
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
import { useToast } from "@/hooks/use-toast"
import { useUser, useFirestore } from "@/firebase"
import { createGoal, submitOnce, explain } from "@/lib/operations"

const formSchema = z.object({
  title: z.string().trim().max(120).min(2, "Título curto demais"),
  targetAmount: z.string().min(1, "Meta é obrigatória"),
  initialAmount: z.string().min(1, "Valor inicial é obrigatório"),
})

interface AddGoalModalProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
}

export function AddGoalModal({ open, onOpenChange, showTrigger = true }: AddGoalModalProps) {
  const { user } = useUser()
  const firestore = useFirestore()
  const [internalOpen, setInternalOpen] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const saving = React.useRef(false)
  const { toast } = useToast()

  const isOpen = open !== undefined ? open : internalOpen
  const setIsOpen = onOpenChange !== undefined ? onOpenChange : setInternalOpen

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      targetAmount: "",
      initialAmount: "0,00",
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

    const target = parseCents(values.targetAmount)
    const initial = parseCents(values.initialAmount)
    if (!Number.isSafeInteger(initial)) {
      form.setError("initialAmount", { message: "Valor inicial inválido" })
      return
    }
    if (!Number.isSafeInteger(target) || target <= 0) {
      form.setError("targetAmount", { message: "Informe um valor positivo dentro do limite" })
      return
    }

    const goal = { title: values.title, targetAmountCents: target, initialAmountCents: initial }
    saving.current = true
    setIsSubmitting(true)
    submitOnce(user.uid, goal, id => createGoal(firestore, user.uid, id, goal)).then(() => {
      setIsOpen(false)
      toast({ title: "Meta criada!", description: `${values.title} foi adicionada aos seus objetivos.` })
    }).catch(error => {
      toast({
        variant: "destructive",
        title: "Não foi possível salvar",
        description: explain(error),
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
          <Button className="bg-primary glow-primary text-white hover:bg-primary/90">
            Nova Meta
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[400px] glass-morphism border-white/10 text-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-headline font-bold">Criar Nova Meta</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Defina o que você quer conquistar.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome da Meta</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex: Viagem, Carro, Reserva..." {...field} className="bg-white/5 border-white/10" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="targetAmount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Valor da Meta (R$)</FormLabel>
                  <FormControl>
                    <Input 
                      {...field} 
                      inputMode="decimal" placeholder="Ex.: 100,50" onFocus={e => e.target.select()}
                      className="bg-white/5 border-white/10" 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="initialAmount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Quanto você já tem? (R$)</FormLabel>
                  <FormControl>
                    <Input 
                      {...field} 
                      inputMode="decimal" placeholder="Ex.: 100,50" onFocus={e => e.target.select()}
                      className="bg-white/5 border-white/10" 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type="submit" className="w-full bg-primary hover:bg-primary/90 mt-4" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : "Começar Meta"}
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
