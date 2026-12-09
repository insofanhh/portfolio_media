import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { googleJobAccessToken, googleJobRunUrl, parseGoogleServiceAccount } from "../src/lib/google-job-auth";
import { pendingRetryDelay } from "../worker/drain-retry";

test("Google dispatcher signs a short-lived JWT for the fixed token endpoint", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const account = { client_email: "fixture@fixture-project.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString() };
  const result = await googleJobAccessToken(account, async (url, options) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    const body = options!.body as URLSearchParams;
    assert.equal(body.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
    const [header, payload, signature] = body.get("assertion")!.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    assert.equal(claims.iss, account.client_email); assert.equal(claims.exp - claims.iat, 3600);
    assert.equal(claims.aud, url); assert.equal(claims.scope, "https://www.googleapis.com/auth/cloud-platform");
    const verify = await crypto.subtle.importKey("spki", publicKey.export({ type: "spki", format: "der" }), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    assert.equal(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", verify, Buffer.from(signature, "base64url"), new TextEncoder().encode(`${header}.${payload}`)), true);
    assert.equal(body.toString().includes("PRIVATE+KEY"), false);
    return Response.json({ access_token: "fixture-access-token", expires_in: 3600 });
  });
  assert.equal(result.accessToken, "fixture-access-token");
  await assert.rejects(googleJobAccessToken(account, async () => new Response("sensitive provider response", { status: 403 })), /HTTP 403/);
});

test("Google target and credential validation rejects malformed or redirected targets", () => {
  assert.equal(googleJobRunUrl("fixture-project", "asia-southeast1", "portfolio-media-worker"), "https://run.googleapis.com/v2/projects/fixture-project/locations/asia-southeast1/jobs/portfolio-media-worker:run");
  assert.throws(() => googleJobRunUrl("../another-project", "asia-southeast1", "worker"));
  assert.throws(() => googleJobRunUrl("fixture-project", "https://untrusted.invalid", "worker"));
  assert.throws(() => parseGoogleServiceAccount("{}"));
  assert.throws(() => parseGoogleServiceAccount("null"));
});

test("Cloud Run drain waits for imminent retries without waiting on distant scheduled work", () => {
  assert.equal(pendingRetryDelay(new Date(11_000), 1_000), 2_000);
  assert.equal(pendingRetryDelay(new Date(2_000), 1_000), 1_000);
  assert.equal(pendingRetryDelay(new Date(121_000), 1_000), 2_000);
  assert.equal(pendingRetryDelay(new Date(1_000_000), 1_000), null);
  assert.equal(pendingRetryDelay(new Date(500), 1_000), 0);
});
