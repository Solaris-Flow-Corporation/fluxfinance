"use client"

import { useState } from "react"
import { EmailAuthProvider, reauthenticateWithCredential, sendEmailVerification, signOut, type User } from "firebase/auth"
import { apiHeaders, useAuth } from "@/firebase"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function Verify({ user }: { user: User }) {
  const auth = useAuth()
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)
  async function verify(resend: boolean) {
    setBusy(true)
    try {
      if (resend) {
        await sendEmailVerification(user)
        setStatus("Confira sua caixa de entrada e a pasta de spam.")
      } else {
        await user.reload()
        if (!user.emailVerified) return setStatus("A confirmação ainda não chegou. Abra o link no e-mail.")
        await user.getIdToken(true)
        location.reload()
      }
    } catch { setStatus("Não foi possível concluir. Aguarde e tente novamente.") }
    finally { setBusy(false) }
  }
  return <main className="max-w-md mx-auto p-6 space-y-4">
    <h1 className="text-xl font-semibold">Confirme seu e-mail</h1>
    <p>Abra o link enviado para {user.email} para acessar seus dados financeiros. Se ainda não recebeu, solicite outro e-mail.</p>
    <p role="status">{status}</p>
    <Button disabled={busy} onClick={() => verify(false)}>Já confirmei</Button>
    <Button disabled={busy} variant="outline" onClick={() => verify(true)}>Reenviar e-mail</Button>
    <Button variant="ghost" onClick={() => signOut(auth)}>Sair</Button>
    <DeleteAccount user={user} />
  </main>
}

export function DeleteAccount({ user }: { user: User }) {
  const auth = useAuth()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  return <details className="text-sm">
    <summary className="cursor-pointer text-red-400">Excluir conta</summary>
    <form className="space-y-3 pt-3" onSubmit={async e => {
      e.preventDefault()
      const form = e.currentTarget
      const data = new FormData(form)
      if (busy || !user.email || data.get("confirm") !== "EXCLUIR") return
      setBusy(true)
      setError("")
      try {
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, String(data.get("password"))))
        const response = await fetch("/api/account", { method: "DELETE",
          headers: { ...await apiHeaders(user), "X-Confirm-Delete": "EXCLUIR" } })
        if (!response.ok) throw Error()
        await signOut(auth)
        location.replace("/login")
      } catch {
        setError("Exclusão não confirmada. Confira a senha e tente novamente em um minuto. Se o acesso estiver bloqueado, entre novamente e repita a exclusão.")
      } finally { form.reset(); setBusy(false) }
    }}>
      <p>Esta ação apaga sua conta, metas e histórico de forma permanente. Digite EXCLUIR e confirme sua senha.</p>
      <Input name="confirm" aria-label="Digite EXCLUIR" required pattern="EXCLUIR" placeholder="EXCLUIR"/>
      <Input name="password" type="password" autoComplete="current-password" required aria-label="Senha atual" placeholder="Senha atual"/>
      <Button variant="destructive" disabled={busy}>Excluir definitivamente</Button>
      <p role="alert">{error}</p>
    </form>
  </details>
}
