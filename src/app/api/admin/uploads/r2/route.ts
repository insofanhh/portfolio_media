import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isR2 } from "@/lib/env";
import { adminMutation, HttpError, routeError } from "@/lib/http";
import { abortR2Upload, beginR2Upload, completeR2Upload, expectedPartBytes, signR2Part, uploadPartSize } from "@/lib/r2-upload";
import { finishUpload } from "@/lib/uploads";
import { removeStored, sourceSize } from "@/lib/storage";
import { dispatchWorker } from "@/lib/worker-dispatch";

const inputSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("begin"), sessionId: z.string().min(1) }),
  z.object({ action: z.literal("part"), sessionId: z.string().min(1), uploadId: z.string().min(1).max(2048), part: z.number().int().positive() }),
  z.object({ action: z.literal("complete"), sessionId: z.string().min(1), uploadId: z.string().min(1).max(2048) }),
  z.object({ action: z.literal("abort"), sessionId: z.string().min(1), uploadId: z.string().min(1).max(2048) }),
]);
export async function POST(request: Request) {
  try {
    const user = await adminMutation(request);
    if (!isR2()) throw new HttpError(404, "R2 chưa được bật.");
    const input = inputSchema.parse(await request.json());
    const session = await db.uploadSession.findUnique({ where: { id: input.sessionId }, include: { media: true } });
    if (!session || session.userId !== user.id) throw new HttpError(404, "Không tìm thấy phiên upload.");
    if (input.action === "abort") { await abortR2Upload(session.path, input.uploadId); return NextResponse.json({ ok: true }); }
    if (session.media.status === "DELETING") throw new HttpError(409, "Media đã bị xóa cùng dự án.");
    // A lost completion response can be retried without overwriting the immutable source.
    if (session.completedAt) {
      if (input.action === "begin") return NextResponse.json({ completed: true });
      if (input.action === "complete") return NextResponse.json({ ok: true });
    }
    if (session.completedAt || session.expiresAt < new Date()) throw new HttpError(400, "Phiên upload đã hoàn tất hoặc hết hạn. Hãy chọn tệp lại.");
    const key = session.path, size = Number(session.media.bytes);
    if (input.action === "begin") return NextResponse.json({ uploadId: await beginR2Upload(key, session.media.mime), partSize: uploadPartSize });
    if (input.action === "part") {
      let bytes: number;
      try { bytes = expectedPartBytes(size, input.part); } catch { throw new HttpError(400, "Phần upload không hợp lệ."); }
      return NextResponse.json({ url: await signR2Part(key, input.uploadId, input.part, bytes) });
    }
    try { await completeR2Upload(key, input.uploadId, size); }
    catch (error) {
      // S3 completion may succeed before a network timeout. HEAD makes retry idempotent.
      if (await sourceSize(key).catch(() => -1) !== size) throw error;
    }
    try { await finishUpload(session.mediaId, key, await sourceSize(key)); }
    catch (error) {
      // Completion may have raced with project deletion after the multipart object was committed.
      if (!await db.media.count({ where: { id: session.mediaId, status: { not: "DELETING" } } })) await removeStored(key);
      throw error;
    }
    await dispatchWorker();
    return NextResponse.json({ ok: true });
  } catch (error) { return routeError(error); }
}
