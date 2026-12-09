import test from "node:test";
import assert from "node:assert/strict";
import { PartUploadError, transferParts } from "../src/lib/multipart-transfer";
import { concurrentMap } from "../src/lib/concurrent-map";

test("multipart upload runs three parts concurrently, retries only failures and keeps progress monotonic", async () => {
  const controller = new AbortController();
  let active = 0, maximum = 0;
  const attempts = new Map<number, number>(), progress: number[] = [];
  await transferParts({ size: 45, partSize: 10, signal: controller.signal, progress: value => progress.push(value), wait: async () => {}, send: async (part, start, end, _signal, report) => {
    attempts.set(part, (attempts.get(part) || 0) + 1);
    active++; maximum = Math.max(maximum, active);
    try {
      report(Math.floor((end - start) / 2));
      await new Promise(resolve => setTimeout(resolve, part === 1 ? 8 : 2));
      if (part === 2 && attempts.get(part) === 1) throw new PartUploadError("Temporary network failure");
      report(end - start);
    } finally { active--; }
  } });
  assert.equal(maximum, 3); assert.equal(attempts.get(2), 2);
  for (const part of [1, 3, 4, 5]) assert.equal(attempts.get(part), 1);
  assert.ok(progress.every((value, index) => index === 0 || value >= progress[index - 1]));
  assert.equal(progress.at(-1), 99);
});

test("permanent part failure cancels and settles in-flight work before abort cleanup", async () => {
  let active = 0, started = 0;
  await assert.rejects(transferParts({ size: 100, partSize: 10, signal: new AbortController().signal, progress: () => {}, send: async (part, _start, _end, signal) => {
    active++; started++;
    try {
      if (part === 1) { await new Promise(resolve => setTimeout(resolve, 2)); throw new PartUploadError("Forbidden", false); }
      await new Promise<void>((_resolve, reject) => { signal.addEventListener("abort", () => reject(signal.reason), { once: true }); });
    } finally { active--; }
  } }), /Forbidden/);
  assert.equal(active, 0); assert.equal(started, 3);
});

test("user cancellation stops multipart retries and does not start new parts", async () => {
  const controller = new AbortController(); let started = 0;
  await assert.rejects(transferParts({ size: 100, partSize: 10, signal: controller.signal, progress: () => {}, send: async (_part, _start, _end, signal) => {
    started++;
    await new Promise<void>((_resolve, reject) => { signal.addEventListener("abort", () => reject(signal.reason), { once: true }); queueMicrotask(() => controller.abort(new DOMException("Cancelled", "AbortError"))); });
  } }), { name: "AbortError" });
  assert.equal(started, 3);
});

test("worker parallel transfers preserve order and settle active tasks on failure", async () => {
  let active = 0, maximum = 0;
  const results = await concurrentMap([1, 2, 3, 4], 2, async value => { active++; maximum = Math.max(maximum, active); await new Promise(resolve => setTimeout(resolve, 5 - value)); active--; return value * 2; });
  assert.deepEqual(results, [2, 4, 6, 8]); assert.equal(maximum, 2);
  await assert.rejects(concurrentMap([1, 2, 3], 2, async value => { active++; try { await new Promise(resolve => setTimeout(resolve, value)); if (value === 1) throw new Error("Transfer failed"); } finally { active--; } }), /Transfer failed/);
  assert.equal(active, 0);
});
