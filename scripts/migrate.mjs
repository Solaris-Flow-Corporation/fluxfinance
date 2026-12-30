import { Firestore } from "@google-cloud/firestore"
import { movement, readCents } from "../src/lib/finance.ts"

const [projectId, mode] = process.argv.slice(2)
if (!projectId || projectId.startsWith("-") || (mode && mode !== "--apply")) {
  throw new Error("npm run migrate -- PROJECT_ID [--apply]")
}
const db = new Firestore({ projectId })
const schema = { contributions: ["amount"], goals: ["initialAmount", "targetAmount"] }

async function scan(write) {
  let pending = 0
  const totals = new Map()
  const sums = { initialAmount: 0n, targetAmount: 0n, amount: 0n }
  for (const [collection, keys] of Object.entries(schema)) {
    for await (const doc of db.collectionGroup(collection).stream()) {
      if (!/^users\/[^/]+\/(goals|contributions)\/[^/]+$/.test(doc.ref.path)) continue
      const patch = {}
      for (const key of keys) {
        const field = key + "Cents"
        const legacy = doc.get(key)
        const current = doc.get(field)
        const cents = readCents(current, legacy, key === "initialAmount")
        // Edited targets can legitimately differ from the original legacy value.
        if (key !== "targetAmount" && legacy !== undefined && cents !== readCents(undefined, legacy, key === "initialAmount")) {
          throw new Error("Campos divergentes em " + doc.ref.path)
        }
        if (key === "amount") {
          const id = doc.get("goalId")
          if (typeof id !== "string" || !id || id.includes("/")) throw new Error("Meta inválida em " + doc.ref.path)
          const path = doc.ref.parent.parent.path + "/goals/" + id
          totals.set(path, (totals.get(path) ?? 0n) + BigInt(movement(doc.data())))
        }
        sums[key] += BigInt(key === "amount" ? movement(doc.data()) : cents)
        if (current === undefined) patch[field] = cents
      }
      if (collection === "goals") {
        const total = Number(totals.get(doc.ref.path) ?? 0n)
        totals.delete(doc.ref.path)
        const initial = patch.initialAmountCents ?? doc.get("initialAmountCents")
        if (!Number.isSafeInteger(total) || total + initial < 0 || !Number.isSafeInteger(total + initial)) throw new Error("Limite excedido em " + doc.ref.path)
        if (doc.get("contributedAmountCents") !== total) patch.contributedAmountCents = total
      }
      if (Object.keys(patch).length) {
        pending++
        if (write) await doc.ref.update(patch, { lastUpdateTime: doc.updateTime })
      }
    }
  }
  if (totals.size) throw new Error("Aportes sem meta correspondente. Revise antes de migrar.")
  console.log({ projectId, write, pending, sums })
  return { pending, sums }
}

try {
  const before = await scan(false)
  if (mode === "--apply" && before.pending) {
    await scan(true)
    const after = await scan(false)
    if (after.pending || Object.keys(before.sums).some(k => before.sums[k] !== after.sums[k])) {
      throw new Error("Confira gravações concorrentes e reconcilie os totais.")
    }
  }
} finally {
  await db.terminate()
}
