"use client"

import { DashboardOverview } from "@/components/dashboard/overview"
import { useGoals } from "./shell"

export default function DashboardPage() {
  return <DashboardOverview goals={useGoals()} />
}
