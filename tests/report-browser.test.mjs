import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as pause } from "node:timers/promises"
import { test } from "node:test"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"
import { chromium } from "playwright"
import { initializeTestEnvironment } from "@firebase/rules-unit-testing"
import { doc, setDoc } from "firebase/firestore"

test("login, relatório, projeção, filtros, CSV e PDF com Firebase emulado", async t => {
  const projectId = "demo-flux-p0"
  const origin = "http://127.0.0.1:3918"
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3918"], { stdio: "inherit" })
  t.after(async () => {
    if (server.exitCode !== null) return
    const closed = once(server, "exit")
    server.kill()
    await closed
  })
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Servidor indisponível")
    if (await fetch(origin + "/manifest.json").then(r => r.ok, () => false)) break
    await pause(200)
  }
  const email = randomUUID() + "@example.org"
  const password = randomUUID()
  const signup = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true })
  })
  assert.ok(signup.ok)
  const { localId } = await signup.json()
  const env = await initializeTestEnvironment({ projectId, firestore: { host: "127.0.0.1", port: 8080 } })
  t.after(() => env.cleanup())
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore()
    const base = "users/" + localId
    const now = new Date()
    for (const id of ["Viagem", "Reserva"]) {
      await setDoc(doc(db, base + "/goals/" + id), {
        title: id, createdAt: new Date(2020,0,1), targetAmountCents: 120000,
        initialAmountCents: 0, contributedAmountCents: id === "Viagem" ? 30000 : 0
      })
    }
    for (let i = 1; i <= 3; i++) {
      await setDoc(doc(db, base + "/contributions/" + i), {
        goalId: "Viagem", amountCents: 10000, date: new Date(now.getFullYear(), now.getMonth() - i, 15)
      })
    }
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 375, height: 820 } })
  page.setDefaultTimeout(15000)
  await page.addInitScript(projectId => {
    window.__FIREBASE_DEFAULTS__ = {
      config: { apiKey: "demo", appId: "demo", projectId },
      emulatorHosts: { auth: "127.0.0.1:9099", firestore: "127.0.0.1:8080" }
    }
  }, projectId)
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ?
    route.continue() : route.abort())
  await page.goto(origin + "/login")
  await page.locator('input[name="email"]').fill(email)
  await page.locator('input[name="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.getByRole("link", {name: "Relatórios"}).click()
  await page.getByText("Evolução mensal").waitFor()
  await page.getByRole("combobox").nth(0).selectOption("Viagem")
  await page.getByRole("combobox").nth(1).selectOption("3")
  await page.getByText(/R\$ 100,00\/mês · conclusão estimada/).waitFor()
  await page.getByText(/R\$ 75,00\/mês em 12 meses/).waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "CSV" }).click()
  const csv = await readFile(await (await download).path(), "utf8")
  assert.equal(csv.match(/;1;100,00/g)?.length, 3)
  assert.ok((await page.pdf()).length > 1000)
  await page.getByRole("combobox").nth(0).selectOption("Reserva")
  await page.getByText("Nenhum aporte no período selecionado.").waitFor()
})
