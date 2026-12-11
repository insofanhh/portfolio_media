import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { isR2 } from "@/lib/env";
import { r2Read } from "@/lib/r2";
import { storagePath } from "@/lib/storage";
import { parseRange } from "@/lib/range";
import { currentProfileMediaId } from "@/lib/profile-media";

export const runtime = "nodejs";
type Context = { params: Promise<{ path: string[] }> };
async function serve(request: Request, context: Context, headOnly = false) {
  const [mediaId, ...parts] = (await context.params).path;
  if (!mediaId || !parts.length || parts.some(p => p === ".." || p === ".")) return new Response(null, { status: 404 });
  const variant = await db.mediaVariant.findUnique({ where: { mediaId_name: { mediaId, name: parts.join("/") } }, include: { media: { include: { _count: { select: { publicReferences: true } }, backstage: { select: { visible: true, publicSnapshot: true } } } } } });
  if (!variant || variant.media.status !== "READY" || variant.kind === "MASTER") return new Response(null, { status: 404 });
  const standalone = variant.media.backstage;
  const published = Boolean(standalone?.visible && standalone.publicSnapshot && variant.publicKey)
    || variant.media._count.publicReferences > 0 && Boolean(variant.publicKey)
    || mediaId === await currentProfileMediaId() && (isR2() ? Boolean(variant.publicKey) : true);
  if (!published && !await currentUser()) return new Response(null, { status: 404 });
  if (published && isR2()) return Response.redirect(variant.publicKey!, 307);
  const bytes = isR2() ? Number(variant.bytes) : (await stat(storagePath(variant.storageKey))).size;
  let range;
  try { range = parseRange(request.headers.get("range"), bytes); }
  catch { return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes}` } }); }
  if (isR2() && range) range.end = Math.min(range.end, range.start + 4 * 1024 ** 2 - 1);
  const headers = new Headers({ "Content-Type": variant.mime, "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", "Cache-Control": published ? "public, max-age=31536000, immutable" : "private, no-store" });
  headers.set("Content-Length", String(range ? range.end - range.start + 1 : bytes));
  if (range) headers.set("Content-Range", `bytes ${range.start}-${range.end}/${bytes}`);
  if (headOnly) return new Response(null, { status: range ? 206 : 200, headers });
  if (isR2()) {
    return new Response(await r2Read(variant.storageKey, range || undefined), { status: range ? 206 : 200, headers });
  }
  return new Response(Readable.toWeb(createReadStream(storagePath(variant.storageKey), range ? { start: range.start, end: range.end } : undefined)) as ReadableStream<Uint8Array>, { status: range ? 206 : 200, headers });
}
export async function GET(request: Request, context: Context) {
  try { return await serve(request, context); } catch { return new Response(null, { status: 404 }); }
}
export async function HEAD(request: Request, context: Context) {
  try { return await serve(request, context, true); } catch { return new Response(null, { status: 404 }); }
}
