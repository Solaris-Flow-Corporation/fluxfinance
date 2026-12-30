import { analyze } from "@/ai/goal-insights"
import { firebaseConfig } from "@/firebase/config"

const recent = new Map<string, number>()

function allow(uid: string) {
  const now = Date.now()
  for (const [key, expires] of recent) if (expires <= now) recent.delete(key)
  if (recent.has(uid) || recent.size >= 500) return false
  recent.set(uid, now + 60000)
  return true
}

export async function POST(request: Request) {
  const result = await analyze(request, {
    firebaseKey: firebaseConfig.apiKey,
    modelKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    allow
  })
  return Response.json(result, { status: result.status, headers: { "Cache-Control": "private, no-store" } })
}
