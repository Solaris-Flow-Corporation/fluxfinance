
"use client"

import { Verify, DeleteAccount } from "@/components/account-security"
import { InstallButton } from "@/components/pwa"
import { ensureProfile, explain } from "@/lib/operations"
import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { useUser, useAuth, useFirestore, useCollection, useMemoFirebase } from "@/firebase"
import { Loader2, LogOut, Wallet, Plus, Home, Target, Coins, User as UserIcon, Settings, Clock } from "lucide-react"
import { signOut } from "firebase/auth"
import { collection, query, orderBy } from "firebase/firestore"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import type { Goal } from "@/lib/finance"
import { AddGoalModal } from "@/components/dashboard/add-goal-modal"
import { AddContributionModal } from "@/components/dashboard/add-contribution-modal"
import { ProfileSettingsModal } from "@/components/dashboard/profile-settings-modal"

const GoalsContext = React.createContext<Goal[]>([])
export function useGoals() {
  return React.useContext(GoalsContext)
}

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const { user, isUserLoading } = useUser()
  const auth = useAuth()
  const firestore = useFirestore()
  const router = useRouter()

  const [isGoalModalOpen, setIsGoalModalOpen] = React.useState(false)
  const [isContributionModalOpen, setIsContributionModalOpen] = React.useState(false)
  const [isProfileModalOpen, setIsProfileModalOpen] = React.useState(false)

  const [profileError, setProfileError] = React.useState("")
  const [retry, setRetry] = React.useState(0)
  React.useEffect(() => {
    if (!user?.emailVerified) return
    let active = true
    ensureProfile(firestore, user.uid).then(() => {
      if (active) setProfileError("")
    }).catch(err => {
      if (active) setProfileError(explain(err))
    })
    return () => { active = false }
  }, [firestore, user, retry])

  const goalsQuery = useMemoFirebase(() => {
    if (!firestore || !user?.emailVerified) return null
    return query(
      collection(firestore, "users", user.uid, "goals"),
      orderBy("createdAt", "desc")
    )
  }, [firestore, user?.uid, user?.emailVerified])

  const { data: goals, isLoading: isGoalsLoading, error: goalsError } = useCollection<Goal>(goalsQuery)

  React.useEffect(() => {
    if (!isUserLoading && !user) {
      router.push("/login")
    }
  }, [user, isUserLoading, router])

  const handleLogout = async () => {
    try {
      await signOut(auth)
      router.push("/login")
    } catch (error) {
      console.error("Erro ao sair:", error)
    }
  }

  if (user && !user.emailVerified) return <Verify user={user}/>

  if (goalsError) return <main role="alert" className="p-6 text-center space-y-4">
    <p>Não foi possível carregar as metas. {explain(goalsError)}</p>
    <button className="text-primary" onClick={() => window.location.reload()}>Tentar novamente</button>
    {user && <DeleteAccount user={user}/>}
    <button className="ml-4" onClick={handleLogout}>Sair</button>
  </main>

  if (isUserLoading || !user || isGoalsLoading || !goals) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-background overflow-x-hidden relative">
      <header style={{ paddingTop: "env(safe-area-inset-top)", height: "calc(4rem + env(safe-area-inset-top))" }} className="flex h-16 shrink-0 items-center border-b border-white/5 px-4 md:px-8 sticky top-0 bg-background/80 backdrop-blur-md z-50">
        <div className="flex-1 flex items-center">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white shadow-lg shadow-primary/20">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center">
          <span className="text-base font-bold tracking-tighter text-white font-headline uppercase">
            Flux Finance
          </span>
        </div>

        <div className="flex-1 flex items-center justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="Perfil" className="flex items-center gap-2 outline-none group hover:bg-white/5 p-1 rounded-full transition-all">
                <div className="text-right hidden md:block">
                  <p className="text-[10px] font-bold text-white leading-none">
                    {user.displayName || "Usuário"}
                  </p>
                  <p className="text-[8px] text-muted-foreground uppercase tracking-widest mt-0.5">
                    Perfil
                  </p>
                </div>
                <div className="h-9 w-9 shrink-0 rounded-full bg-primary/20 flex items-center justify-center border border-primary/30 overflow-hidden group-hover:border-primary/50 transition-colors">
                  <Avatar className="h-full w-full">
                    <AvatarImage src={user.photoURL || ""} />
                    <AvatarFallback className="bg-transparent text-xs font-bold text-primary uppercase">
                      {(user.displayName?.[0] || user.email?.[0] || <UserIcon className="h-4 w-4" />)}
                    </AvatarFallback>
                  </Avatar>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 glass-morphism border-white/10 text-white" sideOffset={8}>
              <DropdownMenuLabel className="font-headline text-xs">Minha Conta</DropdownMenuLabel>
              <InstallButton />
              <DropdownMenuSeparator className="bg-white/10" />
              <DropdownMenuItem 
                onSelect={() => setIsProfileModalOpen(true)}
                className="flex items-center gap-2 cursor-pointer focus:bg-white/10"
              >
                <Settings className="h-4 w-4 text-primary" />
                <span>Configurações</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/10" />
              <DropdownMenuItem 
                onClick={handleLogout}
                className="focus:bg-destructive/20 text-destructive focus:text-destructive cursor-pointer"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>Sair</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <GoalsContext.Provider value={goals}>
        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full pb-32">
          {profileError && <p role="alert" className="mb-4">Perfil pendente. {profileError}{" "}
            <button className="underline" onClick={() => setRetry(n => n + 1)}>Sincronizar perfil</button>
          </p>}
          {children}
        </main>
      </GoalsContext.Provider>

      {/* Modais Controlados */}
      <AddGoalModal 
        open={isGoalModalOpen} 
        onOpenChange={setIsGoalModalOpen} 
        showTrigger={false} 
      />
      <AddContributionModal 
        goals={goals.filter(g => !g.archived)}
        open={isContributionModalOpen} 
        onOpenChange={setIsContributionModalOpen} 
        showTrigger={false} 
      />
      <ProfileSettingsModal 
        open={isProfileModalOpen}
        onOpenChange={setIsProfileModalOpen}
        showTrigger={false}
      />

      {/* Fixed Bottom Nav */}
      <nav className="flux-nav fixed bottom-0 left-0 right-0 bg-card/90 backdrop-blur-xl border-t border-white/5 h-20 z-50 px-6 flex items-center justify-center shadow-[0_-10px_40px_-15px_rgba(0,0,0,0.5)] md:h-16">
        <div className="max-w-[400px] w-full flex items-center justify-between gap-4">
          <button 
            onClick={() => router.push("/")}
            aria-current={path === "/" ? "page" : undefined}
            className="flex flex-col items-center gap-1 text-muted-foreground hover:text-primary aria-[current=page]:text-primary transition-all active:scale-90"
          >
            <Home className="h-5 w-5 md:h-6 md:w-6" />
            <span className="text-[8px] md:text-[9px] font-bold uppercase tracking-tighter">Início</span>
          </button>
          
          <div className="flex flex-col items-center justify-center -mt-10 md:-mt-8">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button aria-label="Ações rápidas" className="h-14 w-14 md:h-16 md:w-16 rounded-full bg-primary glow-primary flex items-center justify-center text-white border-4 border-background shadow-2xl active:scale-95 transition-all cursor-pointer">
                  <Plus className="h-7 w-7 md:h-8 md:w-8" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" className="w-48 mb-4 glass-morphism border-white/10 text-white" sideOffset={10}>
                <DropdownMenuLabel className="text-[10px] uppercase tracking-widest text-muted-foreground text-center">Ações Rápidas</DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-white/10" />
                <DropdownMenuItem 
                  onSelect={() => {
                    setTimeout(() => setIsGoalModalOpen(true), 150)
                  }}
                  className="flex items-center gap-2 cursor-pointer focus:bg-primary/20"
                >
                  <Target className="h-4 w-4 text-primary" />
                  <span>Nova Meta</span>
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onSelect={() => {
                    setTimeout(() => setIsContributionModalOpen(true), 150)
                  }}
                  className="flex items-center gap-2 cursor-pointer focus:bg-primary/20"
                >
                  <Coins className="h-4 w-4 text-primary" />
                  <span>Novo Aporte / Retirada</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <button 
            onClick={() => router.push("/contributions")}
            aria-current={path === "/contributions" ? "page" : undefined}
            className="flex flex-col items-center gap-1 text-muted-foreground hover:text-primary aria-[current=page]:text-primary transition-all active:scale-90"
          >
            <Clock className="h-5 w-5 md:h-6 md:w-6" />
            <span className="text-[8px] md:text-[9px] font-bold uppercase tracking-tighter">Histórico</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
