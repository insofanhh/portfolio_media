import "dotenv/config";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { db } from "../src/lib/db";
import { processMedia } from "./media";
import { deleteMedia, deleteProjectMedia, publishBackstage, publishProject, unpublishProject } from "./publication";
import { reconcileJobs } from "../src/lib/reconcile";
import { pendingRetryDelay } from "./drain-retry";
import { JobDeferredError } from "./deferred-job";

let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

export async function drainOne() {
  const now = new Date();
  await db.processingJob.updateMany({ where: { status: "RUNNING", leaseUntil: { lt: now } }, data: { status: "PENDING", leaseUntil: null } });
  const job = await db.processingJob.findFirst({ where: { status: "PENDING", runAt: { lte: now } }, orderBy: { createdAt: "asc" } });
  if (!job) return false;
  const claimed = await db.processingJob.updateMany({ where: { id: job.id, status: "PENDING", attempts: job.attempts }, data: { status: "RUNNING", attempts: { increment: 1 }, leaseUntil: new Date(Date.now() + 120000) } });
  if (!claimed.count) return true;
  const beat = setInterval(() => { void db.processingJob.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { leaseUntil: new Date(Date.now() + 120000) } }).catch(() => {}); }, 20000);
  const tempRoot = process.env.WORKER_TEMP_DIR || path.join(os.tmpdir(), "frame-worker");
  await mkdir(tempRoot, { recursive: true });
  const directory = await mkdtemp(path.join(tempRoot, "job-"));
  try {
    if (job.type === "PROCESS_MEDIA" && job.mediaId) {
      await processMedia(job.mediaId, job.revision, directory);
      const entry = await db.backstageMedia.findUnique({ where: { mediaId: job.mediaId } });
      if (entry?.visible) await db.processingJob.create({ data: { type: "PUBLISH_BACKSTAGE", mediaId: job.mediaId, revision: entry.revision } });
    }
    if (job.type === "PUBLISH_BACKSTAGE" && job.mediaId) await publishBackstage(job.mediaId, job.revision);
    if (job.type === "PUBLISH_PROJECT" && job.projectId) await publishProject(job.projectId, job.revision);
    if (job.type === "UNPUBLISH_PROJECT") {
      const payload = job.payload as { action?: string; mediaIds?: string[]; waitForJobIds?: string[] } | null;
      if (payload?.action === "DELETE_PROJECT_MEDIA") await deleteProjectMedia(payload.mediaIds || [], payload.waitForJobIds || []);
      else if (job.projectId) await unpublishProject(job.projectId, payload?.mediaIds || []);
    }
    if (job.type === "DELETE_MEDIA" && job.mediaId) await deleteMedia(job.mediaId);
    await db.processingJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", finishedAt: new Date(), leaseUntil: null, error: null } });
    console.log(`[worker] ${job.type} completed (${job.id})`);
  } catch (error) {
    if (error instanceof JobDeferredError) {
      await db.processingJob.update({ where: { id: job.id }, data: { status: "PENDING", attempts: job.attempts, leaseUntil: null, runAt: new Date(Date.now() + 15_000), error: error.message } });
      return true;
    }
    // A project can be deleted while this execution is copying/encoding its files.
    const cancelled = job.projectId && !await db.project.count({ where: { id: job.projectId } })
      || job.type === "PROCESS_MEDIA" && job.mediaId && !await db.media.count({ where: { id: job.mediaId, status: { not: "DELETING" } } });
    if (cancelled) {
      await db.processingJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", finishedAt: new Date(), leaseUntil: null, error: "Đã dừng vì dự án hoặc media đã bị xóa." } });
      return true;
    }
    const message = (error instanceof Error ? error.message : "Xử lý media thất bại.").slice(0, 1500);
    const exhausted = job.attempts + 1 >= job.maxAttempts;
    await db.processingJob.update({ where: { id: job.id }, data: { status: exhausted ? "FAILED" : "PENDING", leaseUntil: null, error: message, runAt: new Date(Date.now() + Math.min(120000, 10000 * 2 ** job.attempts)) } });
    if (job.mediaId && job.type === "PROCESS_MEDIA") await db.media.updateMany({ where: { id: job.mediaId, status: { not: "DELETING" } }, data: { status: exhausted ? "FAILED" : "QUEUED", error: message } });
    if (job.mediaId && job.type === "PUBLISH_BACKSTAGE" && exhausted) await db.backstageMedia.updateMany({ where: { mediaId: job.mediaId, revision: job.revision }, data: { publicationError: message } });
    if (job.projectId) await db.project.updateMany({ where: { id: job.projectId }, data: { publicationState: exhausted ? "FAILED" : "QUEUED", publicationError: message } });
    console.error(`[worker] ${job.type} failed: ${message}`);
  } finally {
    clearInterval(beat);
    const resolvedRoot = path.resolve(tempRoot);
    const resolvedDirectory = path.resolve(directory);
    if (!resolvedDirectory.startsWith(resolvedRoot + path.sep)) throw new Error("Unsafe worker cleanup path");
    await rm(resolvedDirectory, { recursive: true, force: true });
  }
  return true;
}
async function main() {
  const once = process.argv.includes("--once");
  let lastMaintenance = 0;
  console.log(`[worker] ready (${once ? "drain" : "poll"})`);
  while (!stopping) {
    try {
      if (Date.now() - lastMaintenance >= 5 * 60 * 1000) {
        await reconcileJobs();
        lastMaintenance = Date.now();
      }
      const worked = await drainOne();
      if (!worked && once) {
        // Cloud Run must not exit between a transient error and its DB retry time.
        const pending = await db.processingJob.findFirst({ where: { status: "PENDING" }, orderBy: { runAt: "asc" }, select: { runAt: true } });
        const delay = pending ? pendingRetryDelay(pending.runAt) : null;
        if (delay === null) break;
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      if (!worked) await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (error) {
      console.error("[worker]", error instanceof Error ? error.message : "Database unavailable");
      if (once) throw error;
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
  await db.$disconnect();
}
if (!process.env.WORKER_LIBRARY_ONLY) {
  const action = process.argv.includes("--verify")
    ? import("./verify-runtime").then(module => module.verifyWorkerRuntime()).finally(() => db.$disconnect())
    : main();
  action.catch(error => { console.error(error instanceof Error ? error.message : "Worker stopped"); process.exitCode = 1; });
}
