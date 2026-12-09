import "dotenv/config";

const errors: string[] = [];
function check(ok: boolean, message: string) { if (!ok) errors.push(message); }
check(process.env.STORAGE_DRIVER === "r2", "Set STORAGE_DRIVER=r2.");
check(process.env.DATABASE_DRIVER === "tidb", "Set DATABASE_DRIVER=tidb.");
let database: URL | undefined;
try { database = new URL(process.env.DATABASE_URL || ""); } catch { /* Report below without exposing the URL. */ }
check(database?.protocol === "mysql:", "Set a valid MySQL DATABASE_URL.");
check(database?.searchParams.get("sslaccept") === "strict", "Require sslaccept=strict for TiDB; use the system trust store or an explicit trusted sslcert.");
try { const url = new URL(process.env.APP_URL || ""); check(url.protocol === "https:" && !["localhost", "127.0.0.1"].includes(url.hostname) && !/replace/i.test(url.hostname), "Use the final HTTPS APP_URL."); } catch { errors.push("Set APP_URL."); }
for (const name of ["WORKER_SECRET", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_PRIVATE_BUCKET", "R2_PUBLIC_BUCKET"]) check(Boolean(process.env[name]) && !/replace|generate-a-/i.test(process.env[name]!), `Set ${name}.`);
check((process.env.WORKER_SECRET || "").length >= 32, "WORKER_SECRET must contain at least 32 random characters.");
check(process.env.R2_PRIVATE_BUCKET !== process.env.R2_PUBLIC_BUCKET, "Use separate private/public R2 buckets.");
try { const url = new URL(process.env.R2_PUBLIC_BASE_URL || ""); check(url.protocol === "https:" && !/replace/i.test(url.hostname), "Set R2_PUBLIC_BASE_URL."); } catch { errors.push("Set R2_PUBLIC_BASE_URL."); }
check(process.env.MEDIA_WORKER_MODE === "poll" || process.env.MEDIA_WORKER_MODE === "cloud-run", "Set MEDIA_WORKER_MODE=poll or cloud-run.");
if (process.env.MEDIA_WORKER_MODE === "cloud-run") {
  for (const name of ["GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_REGION", "MEDIA_WORKER_JOB"]) check(Boolean(process.env[name]), `Set ${name}.`);
  try { const account = JSON.parse(process.env.GCP_SERVICE_ACCOUNT_JSON || "{}"); check(Boolean(account.client_email && account.private_key), "Provide a valid worker-dispatch service account."); } catch { errors.push("GCP_SERVICE_ACCOUNT_JSON is not valid JSON."); }
}
if (errors.length) { console.error("Production configuration is incomplete:\n" + errors.map(error => `- ${error}`).join("\n")); process.exitCode = 1; }
else console.log("Configuration structure passed. Verify R2 CORS/access, TiDB, worker execution and media playback before launch.");
