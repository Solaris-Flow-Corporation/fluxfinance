import { execFileSync } from "node:child_process"

const [mode, project, backup, target] = process.argv.slice(2)
if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project ?? "")) throw Error("Informe um projeto explícito")
const args = ["firestore"]
if (mode === "schedule" && !backup) {
  args.push("backups", "schedules", "create", "--database=(default)", "--recurrence=daily", "--retention=14d")
} else if (mode === "list" && !backup) {
  args.push("backups", "list")
} else if (mode === "restore" && backup?.startsWith("projects/" + project + "/") &&
  /^projects\/[^/]+\/locations\/[a-z0-9-]+\/backups\/[a-zA-Z0-9-]+$/.test(backup) &&
  /^restore-[a-z0-9-]{1,54}[a-z0-9]$/.test(target ?? "")) {
  args.push("databases", "restore", "--source-backup=" + backup, "--destination-database=" + target)
} else throw Error("Use schedule PROJECT, list PROJECT ou restore PROJECT BACKUP restore-NAME")
args.push("--project=" + project)
if (process.env.FLUX_RECOVERY_PROJECT === project) execFileSync("gcloud", args, { stdio: "inherit" })
else console.log("Simulação:", JSON.stringify(["gcloud", ...args]))
