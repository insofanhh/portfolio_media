import "dotenv/config";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { db } from "../src/lib/db";
import { isR2 } from "../src/lib/env";
import { r2Copy, r2ObjectKey, r2Size, r2StoreFile } from "../src/lib/r2";
import { storagePath } from "../src/lib/storage";

const apply = process.argv.includes("--apply");
function legacyKey(value: string) {
  if (!value.startsWith("https://")) return value;
  const url = new URL(value);
  if (!url.hostname.endsWith(".blob.vercel-storage.com")) throw new Error("Nguồn ngoài Vercel Blob không được hỗ trợ tự động.");
  return decodeURIComponent(url.pathname.slice(1));
}
function rewriteSnapshot(value: Prisma.JsonValue, urls: Map<string, string>): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value, (_name, item) => typeof item === "string" ? urls.get(item) || item : item));
}
async function main() {
  if (!isR2()) throw new Error("Nạp cloudflare.env với STORAGE_DRIVER=r2.");
  const media = await db.media.findMany({ include: { variants: true } });
  const projects = await db.project.findMany({ where: { publicSnapshot: { not: Prisma.DbNull } }, select: { id: true, publicSnapshot: true } });
  console.log(`Migration plan: ${media.length} media, ${media.reduce((n, row) => n + row.variants.length, 0)} variants, ${projects.length} published snapshots.`);
  if (!apply) { console.log("Dry run only. Back up TiDB, pause admin writes and the media worker, then add --apply. Existing objects are never deleted."); return; }
  if (await db.processingJob.count({ where: { status: { in: ["PENDING", "RUNNING"] } } }) || await db.media.count({ where: { status: { in: ["UPLOADING", "PROCESSING"] } } })) throw new Error("Hoàn tất upload/jobs và dừng worker trước migration.");
  await mkdir(".local", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await writeFile(`.local/r2-migration-metadata-${stamp}.json`, JSON.stringify({ media, projects }, (_key, value) => typeof value === "bigint" ? value.toString() : value, 2));
  const directory = await mkdtemp(path.resolve(".local/r2-migration-"));
  const changedMedia: { id: string; old: string; key: string; version: number }[] = [];
  const changedVariants: { id: string; old: string; key: string; oldPublic: string | null; publicKey: string | null }[] = [];
  const urls = new Map<string, string>();
  try {
    let sequence = 0;
    async function copyPrivate(old: string, bytes: bigint, mime: string) {
      let key: string;
      try { key = r2ObjectKey(old); } catch { key = legacyKey(old); }
      if (!old.startsWith("https://")) key = old;
      if (await r2Size(key).catch(() => -1) === Number(bytes)) return key;
      let filename = storagePath(key);
      if (old.startsWith("https://")) {
        legacyKey(old); // Validate the destination before sending a legacy credential.
        const token = process.env.LEGACY_BLOB_READ_WRITE_TOKEN;
        if (!token) throw new Error("Thiếu LEGACY_BLOB_READ_WRITE_TOKEN để đọc bản gốc cũ.");
        const response = await fetch(old, { headers: { Authorization: `Bearer ${token}` }, redirect: "error", signal: AbortSignal.timeout(120000) });
        if (!response.ok || !response.body) throw new Error(`Không đọc được legacy object (HTTP ${response.status}).`);
        filename = path.join(directory, String(++sequence));
        await pipeline(Readable.fromWeb(response.body as never), createWriteStream(filename));
      }
      if ((await stat(filename)).size !== Number(bytes)) throw new Error("Nguồn không khớp dung lượng DB; migration đã dừng.");
      await r2StoreFile(key, filename, mime);
      if (await r2Size(key) !== Number(bytes)) throw new Error("R2 object không khớp dung lượng sau copy.");
      return key;
    }
    for (const row of media) {
      const key = await copyPrivate(row.sourceKey, row.bytes, row.mime);
      changedMedia.push({ id: row.id, old: row.sourceKey, key, version: row.version });
      for (const variant of row.variants) {
        const storageKey = await copyPrivate(variant.storageKey, variant.bytes, variant.mime);
        const publicKey = variant.publicKey ? await r2Copy(storageKey, `published/${row.id}/v${row.version}/${variant.name}`, variant.mime) : null;
        if (variant.publicKey && publicKey) urls.set(variant.publicKey, publicKey);
        // Old local snapshots use API URLs; keep those routes valid after migration too.
        if (publicKey) urls.set(`/api/media/${row.id}/${variant.name}?v=${row.version}`, publicKey);
        changedVariants.push({ id: variant.id, old: variant.storageKey, key: storageKey, oldPublic: variant.publicKey, publicKey });
      }
      console.log(`Copied media ${row.id}.`);
    }
    // Copy all files before changing any database references. Preserve published snapshots,
    // including older published text while a newer draft is being edited.
    await db.$transaction(async tx => {
      for (const item of changedMedia) {
        if ((await tx.media.updateMany({ where: { id: item.id, sourceKey: item.old, version: item.version }, data: { sourceKey: item.key } })).count !== 1) throw new Error("Media thay đổi trong migration; DB đã rollback.");
      }
      for (const item of changedVariants) {
        if ((await tx.mediaVariant.updateMany({ where: { id: item.id, storageKey: item.old, publicKey: item.oldPublic }, data: { storageKey: item.key, publicKey: item.publicKey } })).count !== 1) throw new Error("Variant thay đổi trong migration; DB đã rollback.");
      }
      for (const item of projects) {
        if ((await tx.project.updateMany({ where: { id: item.id, publicSnapshot: { equals: item.publicSnapshot as Prisma.InputJsonValue } }, data: { publicSnapshot: rewriteSnapshot(item.publicSnapshot, urls) } })).count !== 1) throw new Error("Snapshot thay đổi trong migration; DB đã rollback.");
      }
    }, { timeout: 120000 });
    console.log("R2 migration finished. Verify media/public/private access, then deploy or invalidate the website cache. Legacy files were kept.");
  } finally {
    // mkdtemp returns a child under this workspace's ignored directory.
    if (!directory.startsWith(path.resolve(".local") + path.sep)) throw new Error("Unsafe migration cleanup path");
    await rm(directory, { recursive: true, force: true });
  }
}
main().catch(() => { console.error("Migration stopped. Database references were not partially updated. Check configuration, source access and the saved metadata backup; secrets are not logged."); process.exitCode = 1; }).finally(() => db.$disconnect());
