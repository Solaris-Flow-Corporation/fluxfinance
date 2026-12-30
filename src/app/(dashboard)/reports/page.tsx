import { connection } from "next/server"
import { Reports } from "./reports"

export default async function ReportsPage() {
  await connection()
  return <Reports enabled={Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL)} />
}
