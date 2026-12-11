import { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import { appUrl, isR2 } from "../src/lib/env";
import { projectInclude, projectView } from "../src/lib/projects";
import { cancelSourceUpload, publicCopy, removeManagedStored, removeMediaFiles, removeStored } from "../src/lib/storage";
import { concurrentMap } from "../src/lib/concurrent-map";
import { JobDeferredError } from "./deferred-job";
import { currentProfileMediaId } from "../src/lib/profile-media";
import { adminMediaView } from "../src/lib/admin-media-view";

async function notifyCache() {
  try {
    const response = await fetch(new URL("/api/internal/revalidate", appUrl()), { method: "POST", headers: { authorization: `Bearer ${process.env.WORKER_SECRET}` }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) console.warn("Cache notification deferred; public data expires after 60 seconds.");
  } catch { /* Public cache also has a bounded TTL when the web process is restarting. */ }
}
export async function publishProject(projectId: string, revision: number) {
  const project = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: projectInclude });
  if (project.revision !== revision) throw new Error("Bản nháp đã thay đổi. Vui lòng xuất bản lại.");
  if (!project.media.some(m => m.placement === "MAIN")) throw new Error("Hãy thêm tác phẩm chính trước khi xuất bản.");
  if (project.media.some(m => m.media.status !== "READY")) throw new Error("Vẫn còn media chưa xử lý xong.");
  const main = project.media.filter(m => m.placement === "MAIN");
  if (project.type === "PHOTO" && main.some(m => !m.media.mime.startsWith("image/"))) throw new Error("Bộ ảnh chỉ nhận ảnh trong tác phẩm chính. Video hậu trường đặt ở tab Hậu trường.");
  if (project.type === "VIDEO" && !main.some(m => m.media.mime.startsWith("video/"))) throw new Error("Dự án video cần ít nhất một video chính.");
  await db.project.update({ where: { id: projectId }, data: { publicationState: "PUBLISHING", publicationError: null } });
  const unique = [...new Map(project.media.map(row => [row.media.id, row.media])).values()];
  const copies = unique.flatMap(media => media.variants.filter(variant => variant.kind !== "MASTER" && !variant.publicKey).map(variant => ({ media, variant })));
  await concurrentMap(copies, 3, async ({ media, variant }) => {
    const key = await publicCopy(variant.storageKey, `published/${media.id}/v${media.version}/${variant.name}`, variant.mime);
    await db.mediaVariant.update({ where: { id: variant.id }, data: { publicKey: key } });
  });
  const ready = await db.project.findUniqueOrThrow({ where: { id: projectId }, include: projectInclude });
  const snapshot = projectView(ready, true);
  await db.$transaction(async tx => {
    const updated = await tx.project.updateMany({ where: { id: projectId, revision }, data: { status: "PUBLISHED", publishedAt: new Date(), publishedRevision: revision, publicSnapshot: snapshot as unknown as Prisma.InputJsonValue, publicationState: "IDLE", publicationError: null } });
    if (!updated.count) throw new Error("Bản nháp đã thay đổi trong lúc xuất bản. Vui lòng thử lại.");
    await tx.publicMediaReference.deleteMany({ where: { projectId } });
    await tx.publicMediaReference.createMany({ data: unique.map(media => ({ projectId, mediaId: media.id })) });
  });
  await notifyCache();
}
export async function publishBackstage(mediaId: string, revision: number) {
  const entry = await db.backstageMedia.findUnique({ where: { mediaId }, include: { media: { include: { variants: true } } } });
  if (!entry || !entry.visible || entry.revision !== revision || entry.media.status === "DELETING") return;
  if (entry.media.status !== "READY") throw new JobDeferredError("Chờ tối ưu media hậu trường.");
  const media = entry.media;
  await concurrentMap(media.variants.filter(variant => variant.kind !== "MASTER" && !variant.publicKey), 3, async variant => {
    const publicKey = await publicCopy(variant.storageKey, `published/${media.id}/v${media.version}/${variant.name}`, variant.mime);
    await db.mediaVariant.update({ where: { id: variant.id }, data: { publicKey } });
  });
  await db.$transaction(async tx => {
    const locked = await tx.media.updateMany({ where: { id: mediaId, version: media.version, status: "READY" }, data: { updatedAt: new Date() } });
    if (!locked.count) return;
    const ready = await tx.media.findUniqueOrThrow({ where: { id: mediaId }, include: { variants: true } });
    const snapshot = adminMediaView(ready);
    snapshot.alt = entry.alt || entry.title;
    snapshot.caption = entry.caption;
    snapshot.variants = snapshot.variants.filter(variant => ready.variants.find(item => item.id === variant.id)?.publicKey).map(variant => ({ ...variant, url: isR2() ? ready.variants.find(item => item.id === variant.id)!.publicKey! : `${variant.url}?v=${ready.version}` }));
    await tx.backstageMedia.updateMany({ where: { id: entry.id, revision, visible: true }, data: { publicSnapshot: snapshot as unknown as Prisma.InputJsonValue, publishedRevision: revision, publishedAt: new Date(), publicationError: null } });
  });
  await notifyCache();
}
export async function unpublishProject(projectId: string, mediaIds: string[]) {
  await db.$transaction([
    db.publicMediaReference.deleteMany({ where: { projectId } }),
    db.project.update({ where: { id: projectId }, data: { status: "DRAFT", publicSnapshot: Prisma.DbNull, publishedRevision: null, publicationState: "IDLE", publicationError: null } }),
  ]);
  await notifyCache();
  for (const mediaId of mediaIds) {
    await db.$transaction(async tx => {
    if (mediaId === await currentProfileMediaId(tx)) return;
    if (await tx.backstageMedia.count({ where: { mediaId } })) return;
    if (await tx.publicMediaReference.count({ where: { mediaId } })) return;
    // Another project can be publishing the shared media concurrently.
    if (await tx.projectMedia.count({ where: { mediaId, project: { publicationState: { in: ["QUEUED", "PUBLISHING"] } } } })) return;
    const variants = await tx.mediaVariant.findMany({ where: { mediaId, publicKey: { not: null } } });
    for (const variant of variants) {
      if (isR2()) await removeStored(variant.publicKey!, true);
      await tx.mediaVariant.update({ where: { id: variant.id }, data: { publicKey: null } });
    }
    }, { timeout: 20_000 });
  }
}
export async function deleteMedia(mediaId: string) {
  const media = await db.media.findUnique({ where: { id: mediaId }, include: { variants: true, _count: { select: { projects: true, publicReferences: true } } } });
  if (!media || media.status !== "DELETING") return;
  if (await db.backstageMedia.count({ where: { mediaId } })) throw new Error("Media đang dùng trong Hậu trường độc lập.");
  if (mediaId === await currentProfileMediaId()) throw new Error("Ảnh đang dùng làm profile. Hãy gỡ khỏi Cài đặt website trước khi xóa.");
  if (!media.deleteAfter || media.deleteAfter > new Date()) throw new Error("Media vẫn trong thời gian khôi phục.");
  if (media._count.projects || media._count.publicReferences) throw new Error("Media vẫn đang được sử dụng.");
  if (await db.processingJob.count({ where: { mediaId, type: { in: ["PROCESS_MEDIA", "PUBLISH_BACKSTAGE"] }, status: "RUNNING" } })) throw new JobDeferredError("Chờ tác vụ xử lý media kết thúc trước khi dọn tệp.");
  await cancelSourceUpload(media.sourceKey);
  await concurrentMap(media.variants, 4, async variant => {
    if (variant.publicKey && isR2()) await removeManagedStored(variant.publicKey, true);
    await removeManagedStored(variant.storageKey);
  });
  // Also remove partially uploaded outputs which never reached MediaVariant after cancellation.
  await removeMediaFiles(mediaId);
  await removeManagedStored(media.sourceKey);
  await db.media.delete({ where: { id: mediaId } });
}

export async function deleteProjectMedia(mediaIds: string[], waitForJobIds: string[]) {
  if (await db.processingJob.count({ where: { id: { in: waitForJobIds }, status: { in: ["PENDING", "RUNNING"] } } })) {
    throw new JobDeferredError("Chờ tác vụ xuất bản đang chạy dừng trước khi dọn media.");
  }
  await concurrentMap(mediaIds, 2, async mediaId => {
    if (mediaId === await currentProfileMediaId()) return;
    if (await db.backstageMedia.count({ where: { mediaId } })) return;
    const media = await db.media.findUnique({ where: { id: mediaId }, include: { _count: { select: { projects: true, publicReferences: true } } } });
    if (!media) return; // A retry after partial cleanup is safe.
    if (media._count.projects || media._count.publicReferences) return;
    const changed = await db.media.updateMany({ where: { id: mediaId, projects: { none: {} }, publicReferences: { none: {} }, backstage: { is: null } }, data: { status: "DELETING", deleteAfter: new Date() } });
    if (changed.count) await deleteMedia(mediaId);
  });
}
