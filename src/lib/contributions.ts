import {
  collection, doc, where, getDocFromServer, increment, limit, orderBy, query, runTransaction, serverTimestamp, startAfter,
  type Firestore, type QueryDocumentSnapshot, type Timestamp
} from "firebase/firestore"

type Details = { kind?: "deposit" | "withdrawal" | "reversal"; originalId?: string; reason?: string }
export type Payment = Details & { goalId: string; amountCents: number; operationId: string }
export type HistoryEntry = Details & { goalId: string; amountCents?: number; amount?: number; date: Timestamp }

export const pageSize = 20

export function historyPage(db: Firestore, uid: string, cursor?: QueryDocumentSnapshot, month = "") {
  const range = []
  if (month) {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) || month > "9999-11") throw new RangeError("Mês inválido")
    const [year, number] = month.split("-").map(Number)
    range.push(where("date", ">=", new Date(year, number - 1, 1)), where("date", "<", new Date(year, number, 1)))
  }
  return query(collection(db, "users", uid, "contributions"), ...range, orderBy("date", "desc"),
    ...(cursor ? [startAfter(cursor)] : []), limit(pageSize + 1))
}

export async function recordPayment(db: Firestore, uid: string, payment: Payment) {
  const { goalId, amountCents, operationId } = payment
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new RangeError("Valor inválido")
  const delta = payment.kind === "withdrawal" || payment.kind === "reversal" ? -amountCents : amountCents
  const entry = doc(db, "users", uid, "contributions", operationId)
  const goal = doc(db, "users", uid, "goals", goalId)
  function matches(data: Record<string, unknown>) {
    if (data.goalId !== goalId || data.amountCents !== amountCents || data.operationId !== operationId ||
        (data.kind ?? "deposit") !== (payment.kind ?? "deposit") ||
        data.originalId !== payment.originalId || data.reason !== payment.reason) {
      throw new Error("Operação divergente")
    }
  }

  try {
    await runTransaction(db, async tx => {
      const existing = await tx.get(entry)
      if (existing.exists()) return matches(existing.data())
      tx.set(entry, { ...payment, userId: uid, date: serverTimestamp(), createdAt: serverTimestamp() })
      tx.update(goal, {
        contributedAmountCents: increment(delta),
        lastOperationId: operationId,
        updatedAt: serverTimestamp()
      })
    })
  } catch (error) {
    // Concurrent retries can hit the immutable entry rule before the SDK retries.
    if (!(error instanceof Error && "code" in error && error.code === "permission-denied")) throw error
    const committed = await getDocFromServer(entry)
    if (!committed.exists()) throw error
    matches(committed.data())
  }
}

export function reportQuery(db: Firestore, uid: string, start: Date, end: Date) {
  return query(collection(db, "users", uid, "contributions"),
    where("date", ">=", start), where("date", "<", end))
}

// One lookup for the visible deposits, independent of the history cursor and month.
export function reversalQuery(db: Firestore, uid: string, ids: string[]) {
  return query(collection(db, "users", uid, "contributions"), where("originalId", "in", ids))
}
