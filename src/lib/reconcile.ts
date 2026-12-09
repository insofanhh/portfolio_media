import { db } from "./db";

export async function reconcileJobs() {
  const now = new Date();
  await db.$transaction([
    db.processingJob.updateMany({ where: { status: "RUNNING", leaseUntil: { lt: now } }, data: { status: "PENDING", leaseUntil: null } }),
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.media.updateMany({ where: { status: "UPLOADING", upload: { expiresAt: { lt: now } } }, data: { status: "FAILED", error: "Upload chưa hoàn tất trước khi phiên hết hạn. Hãy tải tệp lên lại." } }),
  ]);
}
