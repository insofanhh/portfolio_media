import { isR2 } from "./env";
import { googleJobAccessToken, googleJobRunUrl, parseGoogleServiceAccount } from "./google-job-auth";

let token: { account: string; accessToken: string; expiresAt: number } | undefined;
let pendingToken: { account: string; value: ReturnType<typeof googleJobAccessToken> } | undefined;

export function workerConfigured() {
  return !isR2() || process.env.MEDIA_WORKER_MODE === "poll" || Boolean(process.env.GOOGLE_CLOUD_PROJECT && process.env.MEDIA_WORKER_JOB && process.env.GCP_SERVICE_ACCOUNT_JSON);
}
export async function dispatchWorker() {
  if (!isR2() || process.env.MEDIA_WORKER_MODE === "poll") return;
  if (!workerConfigured()) throw new Error("Chưa cấu hình worker xử lý media cho môi trường R2.");
  const raw = process.env.GCP_SERVICE_ACCOUNT_JSON!;
  const url = googleJobRunUrl(process.env.GOOGLE_CLOUD_PROJECT!, process.env.GOOGLE_CLOUD_REGION || "asia-southeast1", process.env.MEDIA_WORKER_JOB!);
  if (!token || token.account !== raw || token.expiresAt <= Date.now() + 60_000) {
    if (!pendingToken || pendingToken.account !== raw) pendingToken = { account: raw, value: googleJobAccessToken(parseGoogleServiceAccount(raw)) };
    const pending = pendingToken;
    try { token = { account: raw, ...await pending.value }; }
    finally { if (pendingToken === pending) pendingToken = undefined; }
  }
  const response = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token.accessToken}`, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20_000) });
  if (response.status === 401) token = undefined;
  if (!response.ok) throw new Error(`Cloud Run did not accept the worker execution (HTTP ${response.status}). Check dispatcher IAM and the job target.`);
  await response.body?.cancel();
}
