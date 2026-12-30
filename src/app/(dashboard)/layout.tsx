"use client"

import { useUser } from "@/firebase"
import DashboardShell from "./shell"

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user } = useUser()
  return <DashboardShell key={user?.uid}>{children}</DashboardShell>
}
