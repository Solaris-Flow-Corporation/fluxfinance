import { event, secure } from "@/server/security"

export async function POST(request: Request) {
  const code = request.headers.get("X-Flux-Event")
  if (code !== "dashboard_error" && code !== "client_error" && code !== "async_error") return new Response(null, { status: 400 })
  return secure(request, "events", async () => {
    event(code)
    return new Response(null, { status: 204 })
  })
}
