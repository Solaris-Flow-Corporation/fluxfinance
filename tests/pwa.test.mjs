import { after, before, test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as pause } from "node:timers/promises"
import { chromium } from "playwright"

const origin = "http://127.0.0.1:3917"
let server, browser, page

async function startServer() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3917"],
    { stdio: "inherit" })
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Falha ao iniciar o Next.js")
    if (await fetch(origin + "/manifest.json").then(r => r.ok, () => false)) break
    await pause(200)
  }
}

before(async () => {
  await startServer()
  browser = await chromium.launchPersistentContext("", {
    executablePath: process.env.CHROMIUM_PATH, channel: "chromium",
    viewport: { width: 375, height: 800 }
  })
  page = await browser.newPage()
  page.setDefaultTimeout(10000)
  await page.context().route("**/*", route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  await page.goto(origin + "/login")
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 })
})

async function stopServer() {
  if (server && server.exitCode === null) {
    const closed = once(server, "exit")
    server.kill()
    await closed
  }
}

after(async () => {
  await browser?.close()
  await stopServer()
})

test("manifesto instalável com ícones locais nas dimensões anunciadas", async () => {
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json())
  assert.equal(manifest.display, "standalone")
  assert.equal(manifest.start_url, "/")
  assert.equal(manifest.scope, "/")
  assert.ok(manifest.icons.some(icon => icon.purpose === "maskable"))
  for (const icon of manifest.icons) {
    assert.equal(new URL(icon.src, origin).origin, origin)
    const size = await page.evaluate(async url => {
      const image = new Image()
      image.src = url
      await image.decode()
      return [image.naturalWidth, image.naturalHeight].join("x")
    }, icon.src)
    assert.equal(size, icon.sizes)
  }
  const session = await page.context().newCDPSession(page)
  const { installabilityErrors } = await session.send("Page.getInstallabilityErrors")
  assert.deepEqual(installabilityErrors, [])
})

test("o botão usa a oferta de instalação uma única vez", async () => {
  await page.evaluate(() => {
    window.calls = 0
    const event = new Event("beforeinstallprompt", { cancelable: true })
    event.prompt = async () => { window.calls++ }
    window.dispatchEvent(event)
  })
  const button = page.getByRole("button", { name: "Instalar Flux Finance" })
  await button.click()
  await button.waitFor({ state: "hidden" })
  assert.equal(await page.evaluate(() => window.calls), 1)
})

test("modo offline não guarda páginas privadas e permite reconexão", async () => {
  assert.deepEqual(await page.evaluate(async () => {
    const cache = await caches.open("flux-offline-v1")
    return (await cache.keys()).map(r => new URL(r.url).pathname)
  }), ["/offline.html"])
  await page.context().setOffline(true)
  try {
    await page.getByText(/Sem conexão. O saldo/).waitFor()
    await stopServer()
    await page.goto(origin + "/contributions")
    await page.getByRole("heading", { name: "Sem conexão" }).waitFor()
  } finally {
    await startServer()
    await page.context().setOffline(false)
  }
  await page.getByRole("button", { name: "Tentar novamente" }).click()
  await page.waitForURL(origin + "/login")
  await page.locator('input[type="password"]').waitFor()
})
