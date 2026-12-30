import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as pause } from "node:timers/promises"
import { test } from "node:test"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import assert from "node:assert/strict"
import { chromium } from "playwright"
import { initializeTestEnvironment } from "@firebase/rules-unit-testing"
import { doc, setDoc, getDoc, getDocs, collection } from "firebase/firestore"

test("login, relatório, projeção, filtros, CSV e PDF com Firebase emulado", async t => {
  const projectId = "demo-flux-p0"
  const origin = "http://127.0.0.1:3918"
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3918"], { stdio: "inherit", env: { ...process.env, FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIRESTORE_EMULATOR_HOST:"127.0.0.1:8080" } })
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
  await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ?
    route.continue() : route.abort())
  await page.goto(origin + "/login")
  await page.locator('input[name="email"]').fill(email)
  const codes = async () => (await (await fetch("http://127.0.0.1:9099/emulator/v1/projects/demo-flux-p0/oobCodes")).json()).oobCodes.filter(c => c.email === email)
  await page.getByText("Esqueci minha senha").click()
  await page.getByText(/Se houver uma conta/).first().waitFor()
  assert.ok((await codes()).some(c => c.requestType === "PASSWORD_RESET"))
  await page.locator('input[name="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
  await page.getByText("Confirme seu e-mail", { exact:true }).waitFor()
  await page.getByText("Reenviar e-mail").click()
  await page.getByText(/Confira sua caixa/).waitFor()
  const verification = (await codes()).find(c => c.requestType === "VERIFY_EMAIL")
  const confirmed = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=demo", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({oobCode: verification.oobCode})
  })
  assert.ok(confirmed.ok)
  await page.getByText("Já confirmei").click()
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

  await t.test("colagem, confirmação, retirada, estorno e gestão de meta", async () => {
    // The Auth emulator overlays the mobile bottom navigation.
    await page.addStyleTag({ content: ".firebase-emulator-warning { pointer-events: none !important }" })
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
    const button = name => page.getByRole("button", { name, exact: true })
    const dialog = page.getByRole("dialog")
    const open = async name => {
      await button("Ações rápidas").click()
      await page.getByRole("menuitem", { name }).click()
      await dialog.waitFor()
    }
    const select = async () => {
      await open(/Novo Aporte/)
      await dialog.getByRole("combobox").click()
      await page.getByRole("option", { name: "Viagem" }).click()
    }
    await page.getByRole("link", {name:"Minhas metas"}).click()
    await select()
    const amount = page.locator('input[name="amount"]')
    async function paste(text) {
      await amount.focus()
      await amount.selectText()
      await page.evaluate(value => navigator.clipboard.writeText(value), text)
      await page.keyboard.press("Control+v")
      await button("Revisar valor").click()
    }
    await paste("-50,00")
    await dialog.getByText(/valor positivo/).waitFor()
    await paste("100,5")
    await dialog.getByText("Aporte de R$ 100,50").waitFor()
    await button("Voltar").click()
    await paste("R$ 100")
    await dialog.getByText("Saldo após a operação: R$ 400,00").waitFor()
    await button("Confirmar aporte").click()
    await dialog.waitFor({ state: "hidden" })
    await page.getByText("R$ 400,00", {exact:true}).first().waitFor()
    await select()
    await button("Retirada").click()
    await paste("401")
    await dialog.getByText("Saldo insuficiente.").waitFor()
    assert.equal(await button("Confirmar retirada").isDisabled(), true)
    await button("Voltar").click()
    await paste("50")
    await button("Confirmar retirada").click()
    await dialog.waitFor({ state: "hidden" })
    await page.getByText("R$ 350,00", {exact:true}).first().waitFor()
    await page.locator("nav button").last().click()
    await button("Estornar").first().click()
    await dialog.getByLabel("Motivo do estorno").fill("Valor incorreto")
    await button("Confirmar estorno").click()
    await page.getByText("Estorno · Valor incorreto").waitFor()
    await button("Início").click()
    await page.getByText("R$ 250,00", {exact:true}).first().waitFor()
    await open("Nova Meta")
    await dialog.locator('[name="title"]').fill("Estudos")
    await dialog.locator('[name="targetAmount"]').fill("R$ 200")
    await button("Começar Meta").click()
    await dialog.waitFor({state:"hidden"})
    await button("Editar meta").first().click()
    await dialog.locator('[name="title"]').fill("Curso")
    await dialog.locator('[name="target"]').fill("250")
    await button("Salvar meta").click()
    await page.getByText("Curso", {exact:true}).waitFor()
    await button("Arquivar").first().click()
    await button("Confirmar").click()
    await page.locator("summary").click()
    await button("Reativar").click()
    await button("Confirmar").click()
    await page.locator("summary").waitFor({state:"hidden"})
    assert.equal(await page.getByText("Curso",{exact:true}).count(),1)
  })

  await t.test("monitor envia só a categoria e limita eventos por usuário", async () => {
    const pending = page.waitForResponse(r => r.url() === origin + "/api/events")
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent("error", { message: "saldo confidencial" })))
    const response = await pending
    assert.equal(response.status(),204)
    assert.equal(response.request().postData(),null)
    const headers = response.request().headers()
    assert.equal(headers["x-flux-event"], "client_error")
    const send = code => fetch(origin + "/api/events", {
      method:"POST", headers:{ Authorization:headers.authorization, "X-Flux-Event":code }
    })
    assert.equal((await send("texto livre")).status,400)
    assert.equal((await send("client_error")).status,429)
  })

  await t.test("exclusão autenticada remove apenas a conta selecionada", async () => {
    await env.withSecurityRulesDisabled(ctx => setDoc(doc(ctx.firestore(), "users/control"), { safe:true }))
    const denied = await fetch(origin + "/api/account", {method:"DELETE", headers:{"X-Confirm-Delete":"EXCLUIR"}})
    assert.equal(denied.status,401)
    await page.getByRole("button",{name:"Perfil",exact:true}).click()
    await page.getByText("Configurações",{exact:true}).click()
    await page.getByText("Excluir conta",{exact:true}).click()
    await page.getByLabel("Digite EXCLUIR").fill("EXCLUIR")
    await page.getByLabel("Senha atual").fill(password)
    const result = page.waitForResponse(r => r.url() === origin + "/api/account")
    await page.getByText("Excluir definitivamente").click()
    assert.equal((await result).status(),204)
    await page.waitForURL(origin + "/login")
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore()
      assert.equal((await getDoc(doc(db,"users",localId))).exists(),false)
      for (const name of ["goals","contributions"]) assert.ok((await getDocs(collection(db,"users",localId,name))).empty)
      assert.ok((await getDoc(doc(db,"users/control"))).exists())
    })
    const login = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo", {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ email, password })
    })
    assert.equal(login.status,400)
  })
})
