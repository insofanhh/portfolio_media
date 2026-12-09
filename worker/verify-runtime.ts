import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { db } from "../src/lib/db";
import { downloadFile, publicCopy, removeStored, sourceSize, storeFile } from "../src/lib/storage";
import { probeVideo, runFfmpeg } from "./media";

export async function verifyWorkerRuntime() {
  const root = path.resolve(process.env.WORKER_TEMP_DIR || path.join(os.tmpdir(), "frame-worker"));
  await mkdir(root, { recursive: true });
  const directory = await mkdtemp(path.join(root, "verify-"));
  const key = `healthchecks/cloud-run/${randomUUID()}.mp4`;
  let sourceStored = false, published: string | undefined;
  try {
    await db.$queryRaw`SELECT 1`;
    console.log("[verify] TiDB HTTPS connection passed");
    const video = path.join(directory, "fixture.mp4");
    await runFfmpeg(["-f", "lavfi", "-i", "testsrc2=size=360x640:rate=24", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", video]);
    const dimensions = await probeVideo(video);
    if (dimensions.width !== 360 || dimensions.height !== 640) throw new Error("FFmpeg probe dimensions did not match the fixture.");
    const poster = path.join(directory, "poster.jpg");
    await runFfmpeg(["-i", video, "-frames:v", "1", poster]);
    await sharp(poster).resize({ width: 180 }).webp().toFile(path.join(directory, "poster.webp"));
    console.log("[verify] FFmpeg, FFprobe and Sharp passed");
    const expected = await readFile(video);
    const checksum = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");
    sourceStored = true;
    await storeFile(key, video, "video/mp4");
    if (await sourceSize(key) !== expected.byteLength) throw new Error("Private R2 object size mismatch.");
    const downloaded = path.join(directory, "downloaded.mp4");
    await downloadFile(key, downloaded);
    if (checksum(await readFile(downloaded)) !== checksum(expected)) throw new Error("Private R2 checksum mismatch.");
    console.log("[verify] Private R2 upload/download passed");
    const publicPath = key.replace("healthchecks/", "healthchecks-public/");
    published = `${process.env.R2_PUBLIC_BASE_URL?.replace(/\/$/, "")}/${publicPath}`;
    published = await publicCopy(key, publicPath, "video/mp4");
    const response = await fetch(published, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok || checksum(new Uint8Array(await response.arrayBuffer())) !== checksum(expected)) throw new Error("Public R2 copy/HTTP checksum failed.");
    console.log("[verify] Public R2 copy and media HTTP access passed");
  } finally {
    if (published) await removeStored(published, true);
    if (sourceStored) await removeStored(key);
    const resolved = path.resolve(directory);
    if (!resolved.startsWith(root + path.sep)) throw new Error("Unsafe verification cleanup path.");
    await rm(resolved, { recursive: true, force: true });
  }
  console.log("[verify] Complete. Temporary probes removed; no portfolio content changed.");
}
