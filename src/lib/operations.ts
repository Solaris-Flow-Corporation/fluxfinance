import { deleteField, doc, runTransaction, serverTimestamp, type Firestore } from "firebase/firestore"

export class OperationError extends Error {}

export function explain(error: unknown) {
  if (error instanceof OperationError) return error.message
  const code = error && typeof error === "object" && "code" in error ? error.code : ""
  switch (code) {
    case "permission-denied": return "Operação recusada. Confira o saldo, a meta e suas permissões."
    case "unauthenticated":
    case "auth/requires-recent-login": return "Entre novamente para continuar."
    case "auth/email-already-in-use": return "E-mail já cadastrado. Tente entrar na sua conta."
    case "auth/weak-password": return "Escolha uma senha mais forte."
    case "auth/invalid-credential": return "Confira o e-mail e a senha."
    case "auth/too-many-requests": return "Muitas tentativas. Aguarde alguns minutos."
    case "auth/network-request-failed":
    case "unavailable": return "Sem conexão com o serviço. Confira a rede e tente novamente."
    default: return "Não foi possível confirmar a operação. Confira os dados e tente novamente."
  }
}

// Persist only an opaque ID and a fingerprint of the user-scoped intent.
// A retry with the same payload reuses its document ID, even after a reload.
export async function submitOnce(uid: string, intent: object, send: (id: string) => Promise<void>) {
  const bytes = new TextEncoder().encode(JSON.stringify([uid, intent]))
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  const key = "flux:pending:" + Array.from(hash, n => n.toString(16).padStart(2, "0")).join("")
  async function commit() {
    let id: string
    try {
      id = localStorage.getItem(key) ?? crypto.randomUUID()
      localStorage.setItem(key, id)
    } catch {
      throw new OperationError("Habilite o armazenamento do navegador para evitar lançamentos duplicados.")
    }
    await send(id)
    try { localStorage.removeItem(key) }
    catch { throw new OperationError("Registro confirmado. Confira o histórico antes de repetir, pois o navegador não liberou a tentativa.") }
  }
  if (!navigator.locks) return commit()
  return navigator.locks.request(key, { ifAvailable: true }, async lock => {
    if (!lock) throw new OperationError("Esta operação já está em andamento em outra aba.")
    await commit()
  })
}

export type NewGoal = { title: string; targetAmountCents: number; initialAmountCents: number }

export async function createGoal(db: Firestore, uid: string, id: string, goal: NewGoal) {
  const ref = doc(db, "users", uid, "goals", id)
  await runTransaction(db, async tx => {
    const existing = await tx.get(ref)
    if (existing.exists()) {
      const data = existing.data()
      if (data.title !== goal.title || data.targetAmountCents !== goal.targetAmountCents ||
          data.initialAmountCents !== goal.initialAmountCents) {
        throw new OperationError("A meta já foi registrada e alterada. Confira suas metas.")
      }
      return
    }
    tx.set(ref, { ...goal, userId: uid, contributedAmountCents: 0,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  })
}

// The profile document is only a registration marker. Auth is authoritative.
export async function ensureProfile(db: Firestore, uid: string) {
  const ref = doc(db, "users", uid)
  await runTransaction(db, async tx => {
    const user = await tx.get(ref)
    if (!user.exists()) {
      tx.set(ref, { id: uid, createdAt: serverTimestamp() })
    } else if ("email" in user.data() || "displayName" in user.data()) {
      tx.update(ref, { email: deleteField(), displayName: deleteField() })
    }
  })
}
