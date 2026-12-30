"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { Download } from "lucide-react"

type InstallEvent = Event & { prompt(): Promise<unknown> }
const InstallContext = createContext<null | (() => void)>(null)

export function PwaProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => console.warn("Modo offline indisponível"))
    }
    const standalone = matchMedia("(display-mode: standalone)")
    const update = () => setOffline(!navigator.onLine)
    const installed = () => { setPrompt(null); setIos(false) }
    const offer = (event: Event) => {
      if (standalone.matches) return
      event.preventDefault()
      setPrompt(event as InstallEvent)
    }
    update()
    const apple = /iPhone|iPod|iPad/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    setIos(apple && !standalone.matches && !(navigator as Navigator & { standalone?: boolean }).standalone)
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    window.addEventListener("beforeinstallprompt", offer)
    window.addEventListener("appinstalled", installed)
    return () => {
      window.removeEventListener("online", update)
      window.removeEventListener("offline", update)
      window.removeEventListener("beforeinstallprompt", offer)
      window.removeEventListener("appinstalled", installed)
    }
  }, [])

  function install() {
    if (prompt) {
      setPrompt(null)
      void prompt.prompt().catch(() => window.alert("Use o menu do navegador para instalar o Flux Finance."))
    } else {
      window.alert("No Safari, toque em Compartilhar e escolha Adicionar à Tela de Início.")
    }
  }

  return (
    <InstallContext.Provider value={prompt || ios ? install : null}>
      {offline && <div role="status" className="bg-primary text-black text-center text-sm p-2">
        Sem conexão. O saldo pode estar desatualizado. Aguarde a reconexão antes de salvar.
      </div>}
      {children}
    </InstallContext.Provider>
  )
}

export function InstallButton() {
  const install = useContext(InstallContext)
  if (!install) return null
  return (
    <button type="button" onClick={install} className="flex items-center gap-2 p-2 text-sm font-semibold text-primary">
      <Download size={16} /> Instalar Flux Finance
    </button>
  )
}
