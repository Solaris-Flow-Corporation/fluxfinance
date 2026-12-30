import { z } from "zod"

export const indicators = z.object({
  trend: z.enum(["alta", "queda", "estável"]),
  frequency: z.enum(["sem aportes", "regular", "intermitente"]),
  progress: z.enum(["sem metas", "em andamento", "concluída"])
}).strict()

export type Indicators = z.infer<typeof indicators>

export function guidance(data: Indicators) {
  if (data.progress === "sem metas") return "Crie uma meta para acompanhar seu progresso por mês."
  if (data.progress === "concluída") return "Objetivo alcançado. Revise suas prioridades antes de definir uma nova meta."
  if (data.frequency === "sem aportes") return "Não houve meses com movimento líquido positivo. Escolha uma data e um valor inicial que caiba no seu orçamento."
  if (data.frequency === "intermitente") return "Houve meses sem movimento líquido positivo. Experimente dividir o valor mensal em parcelas menores e criar um lembrete."
  if (data.trend === "queda") return "Você manteve a frequência, mas reduziu o movimento líquido mensal. Simule um prazo maior se precisar de mais folga."
  return "Você teve movimento líquido positivo em todos os meses encerrados. Compare sua média com o plano mensal e ajuste o prazo se necessário."
}

// Keep identity checks separate from the generation request. Only enums reach the model.
export async function analyze(request: Request, config: {
  firebaseKey: string; modelKey?: string; model?: string; allow: (uid: string) => boolean
}, send: typeof fetch = fetch) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1]
  if (!token) return { status: 401 }
  const parsed = indicators.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return { status: 400 }
  if (!config.modelKey || !config.model) return { status: 503 }
  const post = (url: string, data: unknown, headers: Record<string, string> = {}) =>
    send(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(data), cache: "no-store", signal: AbortSignal.timeout(12000) })
  try {
    const auth = await post("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
      encodeURIComponent(config.firebaseKey), { idToken: token })
    if (!auth.ok) return { status: 401 }
    const account = (await auth.json()).users?.[0]
    if (!account?.localId || account.disabled) return { status: 401 }
    if (!config.allow(account.localId)) return { status: 429 }
    const prompt = "Em português brasileiro, descreva o padrão de aportes e sugira uma ação simples de organização em até duas frases. Tendência compara o movimento líquido dos dois últimos meses fechados. Frequência conta meses com movimento líquido positivo. Não cite números, produtos financeiros, retornos ou garantias. Dados: " + JSON.stringify(parsed.data)
    const result = await post("https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(config.model) + ":generateContent", {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 1024 }
      }, { "x-goog-api-key": config.modelKey })
    if (!result.ok) return { status: 502 }
    const candidate = (await result.json()).candidates?.[0]
    const message = candidate?.content?.parts?.find((p: { thought?: boolean }) => !p.thought)?.text
    if (candidate?.finishReason !== "STOP" || typeof message !== "string" ||
        !message.trim() || message.length > 600 || /\d|https?:|R\$/.test(message)) return { status: 502 }
    return { status: 200, message: message.trim() }
  } catch {
    return { status: 502 }
  }
}
