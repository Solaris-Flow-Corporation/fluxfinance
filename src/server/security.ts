import { getApps, initializeApp } from "firebase-admin/app"
import { getAuth } from "firebase-admin/auth"
import { getAppCheck } from "firebase-admin/app-check"
import { getFirestore } from "firebase-admin/firestore"
import { firebaseConfig, stage } from "@/firebase/config"
import { reserve } from "./controls"

type Scope = Parameters<typeof reserve>[2]

export function event(code: string) {
  console.error(JSON.stringify({ severity: "ERROR", service: "flux", stage, code }))
}

export async function secure(request: Request, scope: Scope, action: (context: {
  uid: string; db: ReturnType<typeof getFirestore>; auth: ReturnType<typeof getAuth>
}) => Promise<Response>) {
  const reject = (status: number) => new Response(null, { status })
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]
  if (!token) return reject(401)
  try {
    const local = stage === "local"
    const { FIREBASE_AUTH_EMULATOR_HOST: emulator, FIRESTORE_EMULATOR_HOST: store } = process.env
    if (local ? emulator !== "127.0.0.1:9099" || store !== "127.0.0.1:8080" :
      emulator || store || process.env.FLUX_PROJECT_ID !== firebaseConfig.projectId) return reject(503)
    const app = getApps().find(a => a.name === "flux") ?? initializeApp({ projectId: firebaseConfig.projectId }, "flux")
    if (!local) {
      const proof = request.headers.get("X-Firebase-AppCheck")
      if (!proof) return reject(403)
      const checked = await getAppCheck(app).verifyToken(proof).catch(() => null)
      if (checked?.appId !== firebaseConfig.appId) return reject(403)
    }
    const auth = getAuth(app)
    const user = await auth.verifyIdToken(token, true).catch(() => null)
    if (!user) return reject(401)
    if (scope === "account") {
      if (!user.auth_time || Date.now()/1000 - user.auth_time > 300) return reject(401)
    } else if (!user.email_verified) return reject(403)
    const db = getFirestore(app)
    if (scope !== "account" && (await db.collection("_deletions").doc(user.uid).get()).exists) return reject(403)
    if (!await reserve(db, user.uid, scope)) return reject(429)
    return await action({ uid: user.uid, auth, db })
  } catch {
    event(scope + "_failed")
    return reject(503)
  }
}
