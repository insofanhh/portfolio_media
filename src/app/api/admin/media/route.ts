import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { adminMutation, HttpError, routeError } from "@/lib/http";
import { jsonSafe } from "@/lib/utils";
import { dispatchWorker } from "@/lib/worker-dispatch";
import { currentProfileMediaId } from "@/lib/profile-media";

export async function GET(request: Request) {
  try {
    if (!await currentUser()) throw new HttpError(401, "Vui lòng đăng nhập.");
    const query = new URL(request.url).searchParams;
    const cursor = query.get("cursor");
    const search = (query.get("q") || "").trim().slice(0, 200);
    const media = await db.media.findMany({ where: { ...(search ? { originalName: { contains: search } } : {}), NOT: { status: "DELETING", deleteAfter: { lte: new Date() } } }, take: 60, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: { createdAt: "desc" }, include: { variants: true, backstage: { select: { id: true, title: true } }, projects: { include: { project: { select: { id: true, title: true } } } }, _count: { select: { publicReferences: true } } } });
    return NextResponse.json({ items: jsonSafe(media), nextCursor: media.length === 60 ? media[59].id : null });
  } catch (error) { return routeError(error); }
}
export async function POST(request: Request) {
  try {
    const user = await adminMutation(request);
    const { mediaId, action } = z.object({ mediaId: z.string(), action: z.enum(["retry", "delete", "restore"]) }).parse(await request.json());
    const media = await db.media.findUnique({ where: { id: mediaId }, include: { variants: true, _count: { select: { projects: true, publicReferences: true } } } });
    if (!media) throw new HttpError(404, "Không tìm thấy media.");
    if (action === "retry") {
      if (media.status !== "FAILED") throw new HttpError(400, "Chỉ thử lại media đã xử lý lỗi.");
      await db.$transaction([
        db.media.update({ where: { id: mediaId }, data: { status: "QUEUED", error: null } }),
        db.processingJob.create({ data: { mediaId, type: "PROCESS_MEDIA", revision: media.version } }),
      ]);
      await dispatchWorker();
    }
    if (action === "delete") {
      if (mediaId === await currentProfileMediaId()) throw new HttpError(409, "Ảnh đang dùng làm profile trên trang Giới thiệu. Hãy thay hoặc gỡ ảnh trong Cài đặt website trước.");
      if (await db.backstageMedia.count({ where: { mediaId } })) throw new HttpError(409, "Media đang dùng trong Hậu trường. Hãy xóa mục đó trong Hậu trường trước.");
      if (media.status === "DELETING") throw new HttpError(409, "Media đã được yêu cầu xóa.");
      if (media._count.projects || media._count.publicReferences) throw new HttpError(409, "Gỡ media khỏi các dự án trước khi xóa.");
      if (["UPLOADING", "QUEUED", "PROCESSING"].includes(media.status)) throw new HttpError(409, "Chờ upload/xử lý hoàn tất trước khi xóa.");
      const deleteAfter = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await db.$transaction(async tx => {
        if (mediaId === await currentProfileMediaId(tx)) throw new HttpError(409, "Ảnh đang dùng làm profile. Hãy thay hoặc gỡ trong Cài đặt website trước.");
        const changed = await tx.media.updateMany({ where: { id: mediaId, status: { in: ["READY", "FAILED"] }, projects: { none: {} }, publicReferences: { none: {} }, backstage: { is: null } }, data: { status: "DELETING", deleteAfter } });
        if (!changed.count) throw new HttpError(409, "Media đã thay đổi hoặc đang được sử dụng. Hãy tải lại thư viện.");
        await tx.processingJob.create({ data: { mediaId, type: "DELETE_MEDIA", runAt: deleteAfter } });
      });
    }
    if (action === "restore") {
      if (media.status !== "DELETING") throw new HttpError(400, "Media chưa được đưa vào thùng rác.");
      if (media.deleteAfter && media.deleteAfter <= new Date()) throw new HttpError(409, "Media đã được yêu cầu xóa vĩnh viễn và không thể khôi phục.");
      await db.media.update({ where: { id: mediaId }, data: { status: media.variants.length ? "READY" : "FAILED", deleteAfter: null } });
    }
    await db.auditLog.create({ data: { userId: user.id, action: `MEDIA_${action.toUpperCase()}`, targetId: mediaId } });
    return NextResponse.json({ ok: true });
  } catch (error) { return routeError(error); }
}
