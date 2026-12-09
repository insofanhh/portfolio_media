interface GoogleServiceAccount { client_email: string; private_key: string; private_key_id?: string }
const tokenEndpoint = "https://oauth2.googleapis.com/token";
const scope = "https://www.googleapis.com/auth/cloud-platform";
function base64url(bytes: Uint8Array) {
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join("")).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
const encode = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

export function parseGoogleServiceAccount(raw: string): GoogleServiceAccount {
  try {
    const account = JSON.parse(raw) as GoogleServiceAccount;
    if (!account.client_email?.endsWith(".iam.gserviceaccount.com") || !account.private_key?.includes("-----BEGIN PRIVATE KEY-----")) throw new Error();
    return account;
  } catch { throw new Error("GCP_SERVICE_ACCOUNT_JSON is missing or invalid; secret values were not logged."); }
}

export async function googleJobAccessToken(account: GoogleServiceAccount, request: typeof fetch = fetch, now = Date.now()) {
  const timestamp = Math.floor(now / 1000);
  const header = encode({ alg: "RS256", typ: "JWT", ...(account.private_key_id ? { kid: account.private_key_id } : {}) });
  const payload = encode({ iss: account.client_email, scope, aud: tokenEndpoint, iat: timestamp, exp: timestamp + 3600 });
  const pem = account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  let key: CryptoKey;
  try { key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), value => value.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]); }
  catch { throw new Error("Cannot import the Google dispatcher signing key."); }
  const unsigned = `${header}.${payload}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const response = await request(tokenEndpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${base64url(new Uint8Array(signature))}` }), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Google dispatcher authentication failed (HTTP ${response.status}).`);
  const body = await response.json() as { access_token?: string; expires_in?: number };
  if (!body.access_token || !Number.isFinite(body.expires_in) || body.expires_in! <= 0) throw new Error("Google returned an invalid dispatcher token response.");
  return { accessToken: body.access_token, expiresAt: Date.now() + Math.min(body.expires_in!, 3600) * 1000 };
}

export function googleJobRunUrl(project: string, region: string, job: string) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || !/^[a-z]+-[a-z]+[0-9]$/.test(region) || !/^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(job)) throw new Error("Invalid Cloud Run job target.");
  return `https://run.googleapis.com/v2/projects/${project}/locations/${region}/jobs/${job}:run`;
}
