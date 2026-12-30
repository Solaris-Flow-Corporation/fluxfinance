export const stage = process.env.NEXT_PUBLIC_FLUX_ENV || "local"
export const siteKey = process.env.NEXT_PUBLIC_APP_CHECK_SITE_KEY
export const firebaseConfig = stage === "local" ? {
  projectId: "demo-flux-p0", apiKey: "demo", appId: "demo", authDomain: "localhost"
} : {
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
}

const production = "studio-7823404666-80752"
if (stage !== "local" && (
  !["staging", "production"].includes(stage) || !siteKey || !process.env.NEXT_PUBLIC_CONTROLLER || !process.env.NEXT_PUBLIC_PRIVACY_EMAIL ||
  !Object.values(firebaseConfig).every(Boolean) ||
  (stage === "production") !== (firebaseConfig.projectId === production) ||
  firebaseConfig.authDomain !== firebaseConfig.projectId + ".firebaseapp.com"
)) throw new Error("Confira o ambiente, projeto Firebase e App Check.")
