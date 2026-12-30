import { analyze } from "@/ai/goal-insights"
import { event, secure } from "@/server/security"

export async function POST(request: Request) {
  return secure(request, "insights", async () => {
    const result = await analyze(request, {
      modelKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL
    })
    if (result.status >= 500) event("model_failed")
    return Response.json(result, { status: result.status, headers: { "Cache-Control": "private, no-store" } })
  })
}
