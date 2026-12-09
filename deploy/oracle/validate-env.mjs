import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { parse } from "dotenv";

const release = resolve(process.argv[2] || "");
if (!release.startsWith("/opt/portfolio-media/releases/")) throw new Error("Invalid Oracle release path.");
const values = parse(readFileSync("/etc/portfolio-media/worker.env"));
if (values.MEDIA_WORKER_MODE !== "poll" || values.STORAGE_DRIVER !== "r2" || values.DATABASE_DRIVER !== "tidb") throw new Error("Oracle worker requires poll, R2 and TiDB.");
const names = ["DATABASE_URL", "DATABASE_DRIVER", "APP_URL", "STORAGE_DRIVER", "MEDIA_WORKER_MODE", "DEPLOYMENT_PLATFORM", "WORKER_SECRET", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_PRIVATE_BUCKET", "R2_PUBLIC_BUCKET", "R2_PUBLIC_BASE_URL", "MAX_IMAGE_BYTES", "MAX_VIDEO_BYTES", "MAX_STORAGE_BYTES"];
const selected = Object.fromEntries(names.filter(name => values[name] !== undefined).map(name => [name, values[name]]));
const result = spawnSync("runuser", ["-u", "portfolio", "--", "/usr/local/bin/node", "--import", "tsx", "scripts/check-production.ts"], {
  cwd: release, stdio: "inherit", env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: "/var/lib/portfolio-media", NODE_ENV: "production", ...selected },
});
if (result.error || result.status !== 0) throw new Error("Worker environment validation failed; secret values were not printed.");
