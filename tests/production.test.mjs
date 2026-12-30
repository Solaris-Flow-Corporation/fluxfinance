import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"

test("restauração só aceita cópia do mesmo projeto e banco isolado", () => {
  const run = (...args) => spawnSync(process.execPath, ["scripts/recovery.mjs", ...args], {env:{},encoding:"utf8"})
  const source = "projects/demo-flux/locations/us/backups/abc"
  assert.match(run("schedule","demo-flux").stdout,/retention=14d/)
  assert.match(run("restore","demo-flux",source,"restore-drill").stdout,/destination-database=restore-drill/)
  assert.notEqual(run("restore","demo-flux",source,"(default)").status,0)
  assert.notEqual(run("restore","demo-other",source,"restore-drill").status,0)
})

test("homologação não aceita o projeto de produção e exige App Check", () => {
  function check(stage, project, siteKey = "test") {
    return spawnSync(process.execPath, ["src/firebase/config.ts"], {env:{
      NEXT_PUBLIC_FLUX_ENV:stage, NEXT_PUBLIC_FIREBASE_PROJECT_ID:project,
      NEXT_PUBLIC_FIREBASE_API_KEY:"test", NEXT_PUBLIC_FIREBASE_APP_ID:"test",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:project + ".firebaseapp.com", NEXT_PUBLIC_APP_CHECK_SITE_KEY:siteKey,
      NEXT_PUBLIC_CONTROLLER:"Flux", NEXT_PUBLIC_PRIVACY_EMAIL:"test@example.org"
    }}).status
  }
  assert.notEqual(check("staging","studio-7823404666-80752"),0)
  assert.notEqual(check("production","demo-flux"),0)
  assert.notEqual(check("staging","demo-flux",""),0)
  assert.equal(check("staging","demo-flux"),0)
})
