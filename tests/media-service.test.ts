import test from "node:test";
import assert from "node:assert/strict";
import { authorizedServiceRequest, containerEnvironment, ensureProcessor, type ProcessorEnv } from "../cloudflare/media-worker/runner-policy";
import { ffmpegThreadLimit } from "../worker/ffmpeg-options";

const env: ProcessorEnv = {
  MEDIA_CONTAINER_ENABLED: "true", MEDIA_CONTAINER_INSTANCE: "standard-2",
  APP_URL: "https://portfolio.example.invalid", R2_ACCOUNT_ID: "test-account", R2_PRIVATE_BUCKET: "private", R2_PUBLIC_BUCKET: "public", R2_PUBLIC_BASE_URL: "https://media.example.invalid",
  DATABASE_URL: "mysql://test-only.invalid/fixtures", R2_ACCESS_KEY_ID: "fixture-key", R2_SECRET_ACCESS_KEY: "fixture-secret", WORKER_SECRET: "fixture-service-secret",
};

test("media controller stays disabled without opt-in and reuses its singleton", async () => {
  let starts = 0, deletions = 0, alarm = 0, timeout = 0;
  const container = { running: false, images: { base: "fixture-image" }, start() { starts++; this.running = true; }, async setInactivityTimeout(value: number) { timeout = value; } };
  const alarms = { async setAlarm(value: number) { alarm = value; }, async deleteAlarm() { deletions++; } };
  assert.deepEqual(await ensureProcessor(container, alarms, { ...env, MEDIA_CONTAINER_ENABLED: "false" }, 1_000), { enabled: false, running: false });
  assert.equal(starts, 0); assert.equal(deletions, 1); assert.equal(alarm, 0);
  await ensureProcessor(container, alarms, env, 1_000);
  await ensureProcessor(container, alarms, env, 2_000);
  assert.equal(starts, 1); assert.equal(alarm, 62_000); assert.equal(timeout, 180_000);
  container.running = false;
  await ensureProcessor(container, alarms, env, 3_000);
  assert.equal(starts, 2);
});

test("container only receives declared runtime values and requires all secrets", () => {
  const values = containerEnvironment({ ...env, ADMIN_PASSWORD: "must-not-enter-container" } as ProcessorEnv);
  assert.equal(values.ADMIN_PASSWORD, undefined);
  assert.equal(values.STORAGE_DRIVER, "r2"); assert.equal(values.DATABASE_DRIVER, "tidb");
  assert.equal(values.FFMPEG_THREADS, "2");
  assert.throws(() => containerEnvironment({ ...env, DATABASE_URL: "" }), /DATABASE_URL/);
});

test("media control endpoints require the exact service secret", async () => {
  const request = (value?: string) => new Request("https://worker.invalid/wake", { headers: value ? { authorization: value } : {} });
  assert.equal(await authorizedServiceRequest(request(), env.WORKER_SECRET), false);
  assert.equal(await authorizedServiceRequest(request("Bearer wrong"), env.WORKER_SECRET), false);
  assert.equal(await authorizedServiceRequest(request(`Bearer ${env.WORKER_SECRET}`), env.WORKER_SECRET), true);
  assert.equal(await authorizedServiceRequest(request("Bearer anything"), ""), false);
});

test("FFmpeg thread settings remain bounded to reduce memory pressure", () => {
  assert.equal(ffmpegThreadLimit(""), "2"); assert.equal(ffmpegThreadLimit("4"), "4");
  for (const value of ["0", "-1", "9", "2.5", "NaN"]) assert.throws(() => ffmpegThreadLimit(value));
});
