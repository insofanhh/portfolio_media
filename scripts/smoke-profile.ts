import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink } from "node:fs/promises";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { defaultSettings, type Settings } from "../src/lib/types";
import { removeStored } from "../src/lib/storage";

const base = process.env.APP_URL!;
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
assert.equal(process.env.STORAGE_DRIVER, "local");
const marker = `profile-qa-${randomUUID().slice(0, 8)}`;
const filename = `.local/qa/${marker}.jpg`;
let cookie = "", mediaId = "", projectId = "", cleanupJobId = "", invalidVideoId = "";
const previous = await db.siteSettings.findUnique({ where: { id: "site" } });
const initial = { ...defaultSettings, ...(previous?.data as Partial<Settings> || {}) };
async function call(path: string, method = "GET", data?: unknown, auth = true) {
  return fetch(new URL(path, base), { method, headers: { Origin: base, ...(auth && cookie ? { Cookie: cookie } : {}), ...(data === undefined ? {} : { "Content-Type": "application/json" }) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), redirect: "manual" });
}
async function expect(response: Response, status: number) { const text = await response.text(); assert.equal(response.status, status, text.slice(0, 300)); return text ? JSON.parse(text) : null; }
async function waitFor(check: () => Promise<boolean>) { const start = Date.now(); while (Date.now() - start < 100000) { if (await check()) return; await new Promise(resolve => setTimeout(resolve, 900)); } throw new Error("Profile worker did not finish."); }
try {
  const login = await call("/api/auth/login", "POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, false);
  assert.equal(login.status, 200); cookie = login.headers.getSetCookie().find(value => value.startsWith("frame_session="))!.split(";")[0]; await login.body?.cancel();
  const draft = { title: marker, slug: marker, type: "PHOTO", summary: "QA", concept: "QA", scope: "QA", role: "QA", client: "QA", year: 2026, credits: "QA", tags: [], featuredOrder: 9999, coverMediaId: null, seoTitle: "", seoDescription: "", isDemo: true };
  projectId = (await expect(await call("/api/admin/projects", "POST", draft), 201)).id;
  await mkdir(".local/qa", { recursive: true });
  await sharp({ create: { width: 1000, height: 1400, channels: 3, background: "#bb9dcc" } }).jpeg().toFile(filename);
  const bytes = await readFile(filename);
  const reserved = await expect(await call("/api/admin/uploads", "POST", { name: `${marker}.jpg`, mime: "image/jpeg", size: bytes.length, projectId }), 201);
  mediaId = reserved.mediaId;
  await expect(await call(`/api/admin/media/${mediaId}`, "GET", undefined, false), 401);
  const upload = await fetch(new URL(`/api/admin/uploads/local/${mediaId}`, base), { method: "PUT", headers: { Origin: base, Cookie: cookie, "Content-Type": "image/jpeg" }, body: bytes }); await expect(upload, 200);
  await waitFor(async () => (await expect(await call(`/api/admin/media/${mediaId}`), 200)).status === "READY");
  await expect(await call("/api/admin/settings", "PUT", { ...initial, heroProjectId: "", profileMediaId: "missing-profile" }), 400);
  const video = await db.media.create({ data: { originalName: `${marker}-validation.mp4`, sourceKey: `tests/${marker}/validation.mp4`, mime: "video/mp4", status: "READY" } });
  invalidVideoId = video.id;
  await expect(await call("/api/admin/settings", "PUT", { ...initial, heroProjectId: "", profileMediaId: video.id }), 400);
  const settings = { ...initial, heroProjectId: "", profileMediaId: mediaId, profileImageAlt: `Chân dung kiểm thử ${marker}` };
  const saved = await expect(await call("/api/admin/settings", "PUT", settings), 200);
  assert.ok(saved.profileImage.variants.length > 0);
  const html = await (await call("/about", "GET", undefined, false)).text();
  assert.ok(html.includes(settings.profileImageAlt)); assert.ok(html.includes(mediaId));
  const profileUrl = saved.profileImage.variants[0].url;
  const publicImage = await call(profileUrl, "GET", undefined, false); assert.equal(publicImage.status, 200); await publicImage.body?.cancel();
  await expect(await call("/api/admin/media", "POST", { mediaId, action: "delete" }), 409);
  const p = await expect(await call(`/api/admin/projects/${projectId}`), 200);
  await expect(await call(`/api/admin/projects/${projectId}`, "PATCH", { ...draft, revision: p.revision, coverMediaId: mediaId, mediaItems: p.media.map((row: { id: string; placement: string }) => ({ id: row.id, placement: row.placement, alt: marker, caption: "QA", focalX: .5, focalY: .5 })) }), 200);
  await expect(await call(`/api/admin/projects/${projectId}/publish`, "POST"), 202);
  await waitFor(async () => (await expect(await call(`/api/admin/projects/${projectId}`), 200)).publicationState === "IDLE");
  await expect(await call(`/api/admin/projects/${projectId}/publish`, "DELETE"), 202);
  await waitFor(async () => (await expect(await call(`/api/admin/projects/${projectId}`), 200)).publicationState === "IDLE");
  const current = await expect(await call(`/api/admin/projects/${projectId}`), 200);
  cleanupJobId = (await expect(await call(`/api/admin/projects/${projectId}`, "DELETE", { revision: current.revision }), 200)).cleanupJobId;
  await waitFor(async () => (await db.processingJob.findUniqueOrThrow({ where: { id: cleanupJobId } })).status === "SUCCEEDED");
  assert.equal((await db.media.findUniqueOrThrow({ where: { id: mediaId } })).status, "READY");
  const stillPublic = await call(profileUrl, "GET", undefined, false); assert.equal(stillPublic.status, 200); await stillPublic.body?.cancel();
  await expect(await call("/api/admin/settings", "PUT", { ...settings, profileMediaId: "" }), 200);
  assert.ok(!(await (await call("/about", "GET", undefined, false)).text()).includes(mediaId));
  await expect(await call("/api/admin/media", "POST", { mediaId, action: "delete" }), 200);
  console.log("PASS: upload/optimize portrait, reject invalid/video selection, save profile snapshot, anonymous About/image access, pin through unpublish/project deletion, remove profile and release media.");
} finally {
  if (cookie) {
    await expect(await call("/api/admin/settings", "PUT", initial), 200);
    await expect(await call("/api/auth/logout", "POST"), 200);
  }
  if (projectId) await db.project.deleteMany({ where: { id: projectId, slug: marker } });
  if (cleanupJobId) await db.processingJob.deleteMany({ where: { id: cleanupJobId } });
  if (invalidVideoId) await db.media.deleteMany({ where: { id: invalidVideoId, originalName: `${marker}-validation.mp4` } });
  if (mediaId) {
    const media = await db.media.findUnique({ where: { id: mediaId }, include: { variants: true, _count: { select: { projects: true, publicReferences: true } } } });
    if (media && !media._count.projects && !media._count.publicReferences) {
      for (const variant of media.variants) await removeStored(variant.storageKey);
      await removeStored(media.sourceKey); await db.processingJob.deleteMany({ where: { mediaId } }); await db.media.delete({ where: { id: mediaId } });
    }
  }
  await unlink(filename).catch(() => {}); await db.$disconnect();
}
