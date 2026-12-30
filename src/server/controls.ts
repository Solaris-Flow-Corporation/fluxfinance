import type { Firestore } from "firebase-admin/firestore"
import type { Auth } from "firebase-admin/auth"

export async function reserve(db: Firestore, uid: string, scope: "insights" | "events" | "account") {
  const ref = db.collection("_limits").doc(uid)
  return db.runTransaction(async tx => {
    const state = await tx.get(ref)
    const now = Date.now()
    if (state.exists && state.get(scope) > now) return false
    tx.set(ref, { [scope]: now + 60000, expiresAt: new Date(now + 86400000) }, { merge: true })
    return true
  })
}

export async function erase(db: Firestore, auth: Auth, uid: string) {
  // Keep writes blocked through retries and until all previously issued tokens expire.
  const lock = db.collection("_deletions").doc(uid)
  await lock.set({ pending: true })
  await db.recursiveDelete(db.collection("users").doc(uid))
  await db.collection("_limits").doc(uid).delete()
  await auth.deleteUser(uid)
  await lock.set({ pending: false, expiresAt: new Date(Date.now() + 86400000) })
}
