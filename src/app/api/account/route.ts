import { secure } from "@/server/security"
import { erase } from "@/server/controls"

export async function DELETE(request: Request) {
  if (request.headers.get("X-Confirm-Delete") !== "EXCLUIR") return new Response(null, { status: 400 })
  return secure(request, "account", async ({ db, auth, uid }) => {
    await erase(db, auth, uid)
    return new Response(null, { status: 204 })
  })
}
