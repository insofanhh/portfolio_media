import { after, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { adminMutation, HttpError, routeError } from "@/lib/http";
import { projectSchema, mediaEditSchema } from "@/lib/validation";
import { projectInclude } from "@/lib/projects";
import { jsonSafe } from "@/lib/utils";
import { dispatchWorker, workerConfigured } from "@/lib/worker-dispatch";
import { currentProfileMediaId } from "@/lib/profile-media";

type Context = { params: Promise<{ id: string }> };
export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await adminMutation(request);
    const { id } = await params;
    const { revision } = z.object({ revision: z.number().int().nonnegative() }).parse(await request.json());
    if (!workerConfigured()) throw new HttpError(503, "Chưa cấu hình dịch vụ dọn media.");
    const job = await db.$transaction(async tx => {
      const project = await tx.project.findUnique({ where: { id } });
      if (!project) throw new HttpError(404, "Không tìm thấy dự án.");
      const locked = await tx.project.updateMany({
        where: { id, revision },
        data: { revision: { increment: 1 } },
      });
      if (!locked.count) throw new HttpError(409, "Dự án đã thay đổi. Hãy tải lại danh sách và thử lại.");
      // Include assets removed from the draft but still referenced by the live snapshot.
      const links = await tx.projectMedia.findMany({ where: { projectId: id }, select: { mediaId: true } });
      const references = await tx.publicMediaReference.findMany({ where: { projectId: id }, select: { mediaId: true } });
      const mediaIds = [...new Set([...links, ...references].map(row => row.mediaId))];
      await tx.processingJob.updateMany({ where: { projectId: id, status: "PENDING" }, data: { status: "SUCCEEDED", finishedAt: new Date(), error: "Đã hủy vì dự án bị xóa." } });
      const active = await tx.processingJob.findMany({ where: { projectId: id, status: "RUNNING" }, select: { id: true } });
      await tx.project.delete({ where: { id } });
      const orphaned = await tx.media.findMany({ where: { id: { in: mediaIds }, projects: { none: {} }, publicReferences: { none: {} }, backstage: { is: null } }, select: { id: true } });
      const profileId = await currentProfileMediaId(tx);
      const orphanIds = orphaned.map(media => media.id).filter(mediaId => mediaId !== profileId);
      const now = new Date();
      await tx.media.updateMany({ where: { id: { in: orphanIds }, projects: { none: {} }, publicReferences: { none: {} }, backstage: { is: null } }, data: { status: "DELETING", deleteAfter: now, error: null } });
      await tx.uploadSession.updateMany({ where: { mediaId: { in: orphanIds } }, data: { expiresAt: now } });
      await tx.processingJob.updateMany({ where: { mediaId: { in: orphanIds }, status: "PENDING" }, data: { status: "SUCCEEDED", finishedAt: now, error: "Đã hủy vì media bị xóa cùng dự án." } });
      const cleanup = await tx.processingJob.create({ data: { type: "UNPUBLISH_PROJECT", payload: { action: "DELETE_PROJECT_MEDIA", mediaIds, waitForJobIds: active.map(job => job.id) } } });
      await tx.auditLog.create({ data: { userId: user.id, action: "PROJECT_DELETE", targetId: id } });
      return cleanup;
    });
    revalidateTag("published-projects", { expire: 0 });
    // The durable DB task exists before returning; dispatch failure is recovered by reconciliation.
    after(async () => { try { await dispatchWorker(); } catch { console.warn("Media cleanup queued; dispatcher will be retried by reconciliation."); } });
    return NextResponse.json({ ok: true, cleanupJobId: job.id });
  } catch (error) { return routeError(error); }
}

export async function GET(_request: Request, context: Context) {
  try {
    if (!await currentUser()) throw new HttpError(401, "Vui lòng đăng nhập.");
    const { id } = await context.params;
    const project = await db.project.findUnique({ where: { id }, include: projectInclude });
    if (!project) throw new HttpError(404, "Không tìm thấy dự án.");
    return NextResponse.json(jsonSafe(project), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return routeError(error); }
}
export async function PATCH(request: Request, context: Context) {
  try {
    const user = await adminMutation(request);
    const { id } = await context.params;
    const raw = z.record(z.string(), z.unknown()).parse(await request.json());
    const data = projectSchema.parse(raw);
    const revision = z.number().int().nonnegative().parse(raw.revision);
    const current = await db.project.findUnique({ where: { id } });
    if (!current) throw new HttpError(404, "Không tìm thấy dự án.");
    if (current.status === "PUBLISHED" && data.slug !== current.slug) throw new HttpError(409, "Hãy gỡ xuất bản trước khi đổi đường dẫn dự án.");
    if (data.coverMediaId && !await db.projectMedia.count({ where: { projectId: id, mediaId: data.coverMediaId } })) throw new HttpError(400, "Ảnh cover phải thuộc dự án.");
    const items = z.array(mediaEditSchema.extend({ id: z.string(), placement: z.enum(["MAIN", "BEHIND_THE_SCENES"]) })).max(200).optional().parse(raw.mediaItems);
    await db.$transaction(async tx => {
      const result = await tx.project.updateMany({ where: { id, revision }, data: { ...data, revision: { increment: 1 } } });
      if (!result.count) throw new HttpError(409, "Dữ liệu đã thay đổi. Vui lòng tải lại trước khi lưu.");
      if (items) {
        const existing = await tx.projectMedia.findMany({ where: { projectId: id }, select: { id: true } });
        const ids = new Set(existing.map(row => row.id));
        if (items.length !== existing.length || new Set(items.map(item => item.id)).size !== items.length || items.some(item => !ids.has(item.id))) throw new HttpError(409, "Danh sách media đã thay đổi. Hãy tải lại dự án.");
        for (const [sortOrder, item] of items.entries()) { const { id: linkId, ...metadata } = item; await tx.projectMedia.update({ where: { id: linkId }, data: { ...metadata, sortOrder } }); }
      }
    });
    await db.auditLog.create({ data: { userId: user.id, action: "PROJECT_UPDATE", targetId: id } });
    return NextResponse.json({ ok: true, revision: revision + 1 });
  } catch (error) { return routeError(error); }
}
