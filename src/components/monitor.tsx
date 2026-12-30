"use client"

import { useEffect } from "react"
import { apiHeaders } from "@/firebase"

let next = 0
export function reportError(code: "dashboard_error" | "client_error" | "async_error") {
  if (Date.now() < next) return
  next = Date.now() + 60000
  void apiHeaders().then(headers => fetch("/api/events", {
    method: "POST", headers: { ...headers, "X-Flux-Event": code }
  })).catch(() => undefined)
}

export function Monitor() {
  useEffect(() => {
    const error = () => reportError("client_error")
    const rejection = () => reportError("async_error")
    window.addEventListener("error", error)
    window.addEventListener("unhandledrejection", rejection)
    return () => {
      window.removeEventListener("error", error)
      window.removeEventListener("unhandledrejection", rejection)
    }
  }, [])
  return null
}
