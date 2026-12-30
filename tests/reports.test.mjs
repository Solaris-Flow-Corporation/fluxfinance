import { test } from "node:test"
import assert from "node:assert/strict"
import { forecast, monthlyPlan, report, reportCsv } from "../src/lib/reports.ts"
import { analyze, guidance } from "../src/ai/goal-insights.ts"

const now = new Date(2026, 1, 10)
const goals = [
  { id: "a", targetAmount: 16001, currentAmount: 6000 },
  { id: "b", targetAmount: 500, currentAmount: 510 }
]
const entries = [
  { date: new Date(2025, 9, 31, 23, 59), goalId: "a", cents: 300 },
  ...[10,11,12].map(i => ({ date: new Date(2025, i, 1), goalId: "a", cents: 1000 })),
  { date: new Date(2026, 1, 1), goalId: "a", cents: 2000 },
  { date: now, goalId: "b", cents: 510 },
  { date: new Date(2026, 1, 11), goalId: "a", cents: 888 }
]

test("período cruza o ano e exclui valores futuros e anteriores", () => {
  const r = report(now, 3, goals, entries)
  assert.deepEqual(r.rows.map(row => row.sum), [1000,1000,1000,2510])
  assert.equal(r.total, 5510)
  assert.equal(r.average, 1000)
  assert.equal(r.pace, 1000)
  assert.equal(r.duration, 11)
  assert.equal(r.remaining, 10001)
  assert.equal(r.active, 3)
})

test("filtro por meta e CSV brasileiro com meses zerados", () => {
  const r = report(now, 3, goals, entries, "b")
  assert.equal(r.total, 510)
  assert.equal(r.average, 0)
  assert.equal(r.plans.length, 1)
  assert.equal(r.duration, null)
  assert.match(reportCsv(r.rows), /2026-01;0;0,00\r\n2026-02;1;5,10$/)
  assert.match(guidance(r.signals), /alcançado/)
})

test("projeção exige histórico, inclui meses vazios e responde à tendência", () => {
  assert.equal(forecast([0, 0, 20]), null)
  assert.equal(forecast([10, 20]), null)
  assert.ok(forecast([100, 200, 300]) > forecast([300, 200, 100]))
  const r = report(now, 6, goals, entries, "a")
  assert.equal(r.active, 4)
  assert.equal(r.signals.frequency, "intermitente")
  assert.equal(r.average, 550)
  assert.match(guidance(r.signals), /meses sem movimento líquido positivo/)
  assert.equal(report(now, 3, [], []).signals.progress, "sem metas")
})

test("planejamento arredonda para cima e rejeita prazos e saldos inválidos", () => {
  assert.equal(monthlyPlan(10001, 12), 834)
  assert.equal(monthlyPlan(0, 12), 0)
  assert.throws(() => monthlyPlan(200, 0))
  assert.throws(() => report(now, 1, goals, entries))
  assert.throws(() => report(now, 3, goals, [...entries, { goalId: "a", date: now, cents: Number.MAX_SAFE_INTEGER }]))
})

const signals = report(now, 3, goals, entries).signals
const config = { firebaseKey: "project", modelKey: "test", model: "example", allow: () => true }
const request = (body = signals, token = "private-token") => new Request("https://example.org", {
  method: "POST", headers: token ? { authorization: "Bearer " + token } : {}, body: JSON.stringify(body)
})
const auth = () => Response.json({ users: [{ localId: "private-user" }] })
const answer = text => Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] })

test("IA exige autenticação e aceita somente indicadores enumerados", async () => {
  assert.equal((await analyze(request(signals, ""), config)).status, 401)
  assert.equal((await analyze(request({ ...signals, saldo: 1000 }), config)).status, 400)
  assert.equal((await analyze(request(), config, async () => Response.json({ users: [] }))).status, 401)
  assert.equal((await analyze(request(), { ...config, allow: () => false }, auth)).status, 429)
})

test("Gemini simulado recebe só os indicadores sem identificação nem token", async () => {
  const calls = []
  const result = await analyze(request(), config, async (url, options) => {
    calls.push({ url, options })
    return calls.length === 1 ? auth() : answer("Mantenha uma rotina de aportes.")
  })
  assert.equal(result.status, 200)
  assert.equal(calls.length, 2)
  assert.match(calls[1].url, /generativelanguage.googleapis.com/)
  assert.ok(JSON.parse(calls[1].options.body).contents[0].parts[0].text.endsWith(JSON.stringify(signals)))
  assert.doesNotMatch(JSON.stringify(calls[1]), /private-token|private-user|10001/)
})

test("análise local continua disponível sem chave, com erro externo ou resposta numérica", async () => {
  assert.equal((await analyze(request(), { ...config, modelKey: undefined })).status, 503)
  assert.equal((await analyze(request(), config, async () => { throw Error() })).status, 502)
  assert.equal((await analyze(request(), config, async url => url.includes("lookup") ? auth() : answer("Deposite R$ 300."))).status, 502)
  assert.ok(guidance(signals).length > 10)
})

test("CSV e relatório mostram movimento líquido negativo e deixam metas arquivadas fora do plano", () => {
  const r = report(now,3,[{...goals[0],archived:true}],[
    {date:now,goalId:"a",cents:150},{date:now,goalId:"a",outflow:true,cents:201}
  ])
  assert.equal(r.total,-51)
  assert.equal(r.plans.length,0)
  assert.match(reportCsv(r.rows),/;2;-0,51$/)
})
