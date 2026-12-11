import { after, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { adminMutation, HttpError, routeError } from "@/lib/http";
import { backstageSchema } from "@/lib/validation";
import { currentProfileMediaId } from "@/lib/profile-media";
import { dispatchWorker } from "@/lib/worker-dispatch";

type Context = { params: Promise<{ id: string }> };
function dispatch() { after(async () => { try { await dispatchWorker(); } catch { console.warn("Backstage work queued for reconciliation."); } }); }

export async function PATCH(request: Request, { params }: Context) {
  try {
    const user = await adminMutation(request);
    const { id } = await params;
    const { revision, ...data } = backstageSchema.parse(await request.json());
    await db.$transaction(async tx => {
      const entry = await tx.backstageMedia.findUnique({ where: { id } });
      if (!entry) throw new HttpError(404, "Không tìm thấy hậu trường.");
      // Serialize edits with processing's READY transition. Either this request queues
      // publication, or processing sees the committed visibility and queues it.
      await tx.media.updateMany({ where: { id: entry.mediaId }, data: { updatedAt: new Date() } });
      const ready = await tx.media.updateMany({ where: { id: entry.mediaId, status: "READY" }, data: { status: "READY" } });
      const changed = await tx.backstageMedia.updateMany({ where: { id, revision }, data: {
        ...data, revision: { increment: 1 }, publicationError: null,
        ...(!data.visible ? { publicSnapshot: Prisma.DbNull, publishedRevision: null } : {}),
      } });
      if (!changed.count) throw new HttpError(409, "Hậu trường đã thay đổi. Hãy tải lại trước khi lưu.");
      if (data.visible && ready.count) await tx.processingJob.create({ data: { type: "PUBLISH_BACKSTAGE", mediaId: entry.mediaId, revision: revision + 1 } });
      await tx.auditLog.create({ data: { userId: user.id, action: "BACKSTAGE_UPDATE", targetId: id } });
    });
    revalidateTag("published-backstage", { expire: 0 });
    dispatch();
    return NextResponse.json({ ok: true });
  } catch (error) { return routeError(error); }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    const user = await adminMutation(request);
    const { id } = await params;
    const { revision } = z.object({ revision: z.number().int().nonnegative() }).parse(await request.json());
    await db.$transaction(async tx => {
      const profileId = await currentProfileMediaId(tx);
      const entry = await tx.backstageMedia.findUnique({ where: { id } });
      if (!entry) throw new HttpError(404, "Không tìm thấy hậu trường.");
      // Serialize with publication before detaching the last standalone reference.
      await tx.media.updateMany({ where: { id: entry.mediaId }, data: { updatedAt: new Date() } });
      const removed = await tx.backstageMedia.deleteMany({ where: { id, revision } });
      if (!removed.count) throw new HttpError(409, "Hậu trường đã thay đổi. Hãy tải lại trước khi xóa.");
      const media = await tx.media.findUnique({ where: { id: entry.mediaId }, include: { _count: { select: { projects: true, publicReferences: true } } } });
      if (media && !media._count.projects && !media._count.publicReferences && media.id !== profileId) {
        const deleteAfter = new Date(Date.now() + 7 * 86400000);
        await tx.media.update({ where: { id: media.id }, data: { status: "DELETING", deleteAfter } });
        await tx.uploadSession.updateMany({ where: { mediaId: media.id }, data: { expiresAt: new Date() } });
        await tx.processingJob.updateMany({ where: { mediaId: media.id, status: "PENDING" }, data: { status: "SUCCEEDED", finishedAt: new Date() } });
        await tx.processingJob.create({ data: { type: "DELETE_MEDIA", mediaId: media.id, runAt: deleteAfter } });
      }
      await tx.auditLog.create({ data: { userId: user.id, action: "BACKSTAGE_DELETE", targetId: id } });
    });
    revalidateTag("published-backstage", { expire: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) { return routeError(error); }
}
