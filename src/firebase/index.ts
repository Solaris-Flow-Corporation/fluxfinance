'use client';

import { firebaseConfig, siteKey, stage } from '@/firebase/config';
import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type User } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken, type AppCheck } from "firebase/app-check"

let check: AppCheck | undefined

export async function apiHeaders(user: User | null = getAuth().currentUser) {
  const token = await user?.getIdToken()
  if (!token) throw new Error("Sessão expirada")
  const headers: Record<string, string> = { Authorization: "Bearer " + token, "Content-Type": "application/json" }
  if (check) headers["X-Firebase-AppCheck"] = (await getToken(check)).token
  return headers
}

export function initializeFirebase() {
  if (getApps().length) return getSdks(getApp())
  const app = initializeApp(firebaseConfig)
  if (typeof window !== "undefined" && siteKey && stage !== "local") {
    check = initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true })
  }
  const services = getSdks(app)
  if (typeof window !== "undefined" && stage === "local" && ["localhost", "127.0.0.1"].includes(location.hostname)) {
    connectAuthEmulator(services.auth, "http://127.0.0.1:9099", { disableWarnings: true })
    connectFirestoreEmulator(services.firestore, "127.0.0.1", 8080)
  }
  return services
}

export function getSdks(firebaseApp: FirebaseApp) {
  return {
    firebaseApp,
    auth: getAuth(firebaseApp),
    firestore: getFirestore(firebaseApp)
  };
}

export * from './provider';
export * from './client-provider';
export * from './firestore/use-collection';
export * from './firestore/use-doc';
export * from './non-blocking-login';
export * from './errors';
export * from './error-emitter';
