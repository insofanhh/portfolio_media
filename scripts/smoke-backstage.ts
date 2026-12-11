import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, unlink } from "node:fs/promises";
import sharp from "sharp";

assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(process.env.DATABASE_URL!).hostname));
const base = process.env.APP_URL!;
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
assert.equal(process.env.STORAGE_DRIVER, "local");
const { db } = await import("../src/lib/db");
const { removeMediaFiles, removeManagedStored } = await import("../src/lib/storage");
const marker = `backstage-qa-${randomUUID().slice(0, 8)}`;
const mediaIds: string[] = [], files: string[] = [], entryIds: string[] = [];
let cookie = "", projectId = "", cleanupJobId = "";
async function call(path: string, method = "GET", data?: unknown, auth = true) {
  return fetch(new URL(path, base), { method, headers: { Origin: base, ...(auth && cookie ? { Cookie: cookie } : {}), ...(data === undefined ? {} : { "Content-Type": "application/json" }) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), redirect: "manual" });
}
async function expect(response: Response, status: number) { const text = await response.text(); assert.equal(response.status, status, text.slice(0, 400)); return text ? JSON.parse(text) : null; }
async function waitFor(check: () => Promise<boolean>) { const start = Date.now(); while (Date.now() - start < 120000) { if (await check()) return; await new Promise(resolve => setTimeout(resolve, 700)); } throw new Error("Backstage processing/publication did not finish."); }
async function entry(mediaId: string) { return db.backstageMedia.findUniqueOrThrow({ where: { mediaId } }); }
async function edit(mediaId: string, visible: boolean, title = marker) {
  const current = await entry(mediaId);
  await expect(await call(`/api/admin/backstage/${current.id}`, "PATCH", { title, alt: "Hậu trường kiểm thử", caption: "Caption kiểm thử", sortOrder: 0, visible, revision: current.revision }), 200);
}
try {
  await expect(await call("/api/admin/backstage", "GET", undefined, false), 401);
  const login = await call("/api/auth/login", "POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, false);
  assert.equal(login.status, 200); cookie = login.headers.getSetCookie().find(value => value.startsWith("frame_session="))!.split(";")[0]; await login.body?.cancel();
  await mkdir(".local/qa", { recursive: true });
  files.push(`.local/qa/${marker}.jpg`, `.local/qa/${marker}.mp4`);
  await sharp({ create: { width: 800, height: 1100, channels: 3, background: "#bb9dcc" } }).jpeg().toFile(files[0]);
  await promisify(execFile)(process.env.FFMPEG_PATH || "ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=purple:s=240x426:r=12", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", files[1]], { windowsHide: true });
  for (const [i, file] of files.entries()) {
    const bytes = await readFile(file), mime = i === 0 ? "image/jpeg" : "video/mp4";
    const reserved = await expect(await call("/api/admin/uploads", "POST", { name: `${marker}.${i === 0 ? "jpg" : "mp4"}`, mime, size: bytes.length, backstage: true }), 201);
    mediaIds.push(reserved.mediaId); entryIds.push((await entry(reserved.mediaId)).id);
    if (i === 0) await edit(reserved.mediaId, false);
    assert.equal(await db.projectMedia.count({ where: { mediaId: reserved.mediaId } }), 0);
    const upload = await fetch(`${base}/api/admin/uploads/local/${reserved.mediaId}`, { method: "PUT", headers: { Origin: base, Cookie: cookie, "Content-Type": mime }, body: bytes }); await expect(upload, 200);
    if (i === 0) await edit(reserved.mediaId, true);
  }
  await waitFor(async () => { const rows = await db.backstageMedia.findMany({ where: { id: { in: entryIds } } }); return rows.length === 2 && rows.every(row => row.publishedRevision === row.revision); });
  const listing = await expect(await call(`/api/admin/backstage?q=${marker}`), 200); assert.equal(listing.items.length, 2);
  const gallery = await (await call("/backstage", "GET", undefined, false)).text();
  assert.ok(gallery.includes(marker)); assert.ok(gallery.includes(mediaIds[0])); assert.ok(gallery.includes(mediaIds[1]));
  const home = await (await call("/", "GET", undefined, false)).text(); assert.ok(home.includes('href="/backstage"')); assert.ok(home.includes(mediaIds[0]));
  const publicImage = (await entry(mediaIds[0])).publicSnapshot as { variants: { url: string }[] };
  const imageResponse = await call(publicImage.variants[0].url, "GET", undefined, false); assert.equal(imageResponse.status, 200); await imageResponse.body?.cancel();
  await expect(await call("/api/admin/media", "POST", { mediaId: mediaIds[0], action: "delete" }), 409);
  const before = await entry(mediaIds[0]);
  await edit(mediaIds[0], false, `${marker}-hidden`);
  assert.ok(!(await (await call("/backstage", "GET", undefined, false)).text()).includes(`${marker}-hidden`));
  assert.equal((await call(publicImage.variants[0].url, "GET", undefined, false)).status, 404);
  await expect(await call(`/api/admin/backstage/${before.id}`, "PATCH", { title: marker, alt: "", caption: "", sortOrder: 0, visible: true, revision: before.revision }), 409);
  await edit(mediaIds[0], true, `${marker}-updated`);
  await waitFor(async () => { const row = await entry(mediaIds[0]); return row.publishedRevision === row.revision; });
  const draft = { title: `${marker}-project`, slug: marker, type: "PHOTO", summary: "QA", concept: "QA", scope: "QA", role: "QA", client: "QA", year: 2026, credits: "QA", tags: [], featuredOrder: 9999, coverMediaId: null, seoTitle: "", seoDescription: "", isDemo: true };
  projectId = (await expect(await call("/api/admin/projects", "POST", draft), 201)).id;
  for (const placement of ["MAIN", "BEHIND_THE_SCENES"]) await expect(await call(`/api/admin/projects/${projectId}/media`, "POST", { mediaId: mediaIds[0], placement }), 200);
  const attached = await expect(await call(`/api/admin/projects/${projectId}`), 200);
  await expect(await call(`/api/admin/projects/${projectId}/media`, "PUT", { items: attached.media.map((row: { id: string; placement: string }) => ({ id: row.id, placement: row.placement, alt: marker, caption: "QA", focalX: .5, focalY: .5 })) }), 200);
  await expect(await call(`/api/admin/projects/${projectId}/publish`, "POST"), 202);
  await waitFor(async () => (await db.project.findUniqueOrThrow({ where: { id: projectId } })).status === "PUBLISHED");
  const merged = await (await call("/backstage", "GET", undefined, false)).text(); assert.ok(merged.includes(`${marker}-project`));
  await expect(await call(`/api/admin/projects/${projectId}/publish`, "DELETE"), 202);
  await waitFor(async () => (await db.project.findUniqueOrThrow({ where: { id: projectId } })).publicationState === "IDLE");
  assert.ok((await db.mediaVariant.findFirst({ where: { mediaId: mediaIds[0] } }))?.publicKey);
  const revision = (await db.project.findUniqueOrThrow({ where: { id: projectId } })).revision;
  cleanupJobId = (await expect(await call(`/api/admin/projects/${projectId}`, "DELETE", { revision }), 200)).cleanupJobId;
  await waitFor(async () => (await db.processingJob.findUniqueOrThrow({ where: { id: cleanupJobId } })).status === "SUCCEEDED");
  assert.equal((await db.media.findUniqueOrThrow({ where: { id: mediaIds[0] } })).status, "READY");
  for (const mediaId of mediaIds) {
    const row = await entry(mediaId);
    await expect(await call(`/api/admin/backstage/${row.id}`, "DELETE", { revision: row.revision + 1 }), 409);
    await expect(await call(`/api/admin/backstage/${row.id}`, "DELETE", { revision: row.revision }), 200);
    assert.equal((await db.media.findUniqueOrThrow({ where: { id: mediaId } })).status, "DELETING");
  }
  assert.ok(!(await (await call("/backstage", "GET", undefined, false)).text()).includes(marker));
  console.log("PASS: independent image/video upload → optimize → automatic publish; anonymous gallery/home/media access; edit/hide/conflicts; protect through project unpublish/delete; standalone deletion removes public entries.");
} finally {
  if (cookie) await expect(await call("/api/auth/logout", "POST"), 200);
  if (projectId) await db.project.deleteMany({ where: { id: projectId, slug: marker } });
  await db.backstageMedia.deleteMany({ where: { id: { in: entryIds } } });
  for (const id of mediaIds) {
    const media = await db.media.findUnique({ where: { id }, include: { variants: true } });
    if (!media || !media.originalName.startsWith(marker)) continue;
    await db.processingJob.deleteMany({ where: { mediaId: id } });
    await removeMediaFiles(id); await removeManagedStored(media.sourceKey);
    await db.media.delete({ where: { id } });
  }
  if (cleanupJobId) await db.processingJob.deleteMany({ where: { id: cleanupJobId } });
  await db.auditLog.deleteMany({ where: { targetId: { in: [...entryIds, ...mediaIds, ...(projectId ? [projectId] : [])] } } });
  for (const file of files) await unlink(file).catch(() => {});
  await db.$disconnect();
}
