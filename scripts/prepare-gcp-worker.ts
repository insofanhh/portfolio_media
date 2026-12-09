import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parse } from "dotenv";

const root = resolve(import.meta.dirname, "..");
const env = parse(await readFile(resolve(root, ".local/cloudflare.env")));
const secretNames = { "portfolio-database-url": "DATABASE_URL", "portfolio-r2-access-key": "R2_ACCESS_KEY_ID", "portfolio-r2-secret-key": "R2_SECRET_ACCESS_KEY", "portfolio-worker-secret": "WORKER_SECRET" };
const publicNames = ["APP_URL", "R2_ACCOUNT_ID", "R2_PRIVATE_BUCKET", "R2_PUBLIC_BUCKET", "R2_PUBLIC_BASE_URL"];
for (const name of [...Object.values(secretNames), ...publicNames]) if (!env[name]?.trim()) throw new Error(`Missing ${name} in .local/cloudflare.env`);
const directory = resolve(root, ".local/gcp-secrets");
await mkdir(directory, { recursive: true, mode: 0o700 });
for (const [secret, name] of Object.entries(secretNames)) await writeFile(resolve(directory, `${secret}.txt`), env[name], { mode: 0o600 });
const runtime = { ...Object.fromEntries(publicNames.map(name => [name, env[name]])), DATABASE_DRIVER: "tidb", STORAGE_DRIVER: "r2", MEDIA_WORKER_MODE: "poll", DEPLOYMENT_PLATFORM: "cloudflare", WORKER_TEMP_DIR: "/work/jobs", FFMPEG_THREADS: "2", MALLOC_ARENA_MAX: "2" };
// JSON is valid YAML and preserves quoting for --env-vars-file without interpolation.
await writeFile(resolve(root, ".local/gcp-runtime.yaml"), JSON.stringify(runtime, null, 2) + "\n", { mode: 0o600 });
console.log("Prepared ignored runtime values and four individual secret files under .local/. No credentials uploaded and no Google Cloud resources created.");
