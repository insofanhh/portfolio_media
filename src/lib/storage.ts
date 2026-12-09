import { createWriteStream } from "node:fs";
import { mkdir, readFile, stat, unlink, copyFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { isR2 } from "./env";
import { r2Copy, r2Read, r2Remove, r2Size, r2StoreFile } from "./r2";

export function storagePath(key: string) {
  const base = path.resolve(process.env.LOCAL_STORAGE_DIR || ".local/storage");
  const resolved = path.resolve(base, key);
  if (!resolved.startsWith(base + path.sep)) throw new Error("Invalid storage path");
  return resolved;
}
export async function writeSource(key: string, body: ReadableStream<Uint8Array>, maximum: number) {
  if (isR2()) throw new Error("R2 uploads must go directly from the browser.");
  const target = storagePath(key);
  await mkdir(path.dirname(target), { recursive: true });
  let size = 0;
  const reader = body.getReader();
  async function* chunks() {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maximum) throw new Error("Tệp vượt quá dung lượng được phép.");
      yield Buffer.from(chunk.value);
    }
  }
  try {
    await pipeline(Readable.from(chunks()), createWriteStream(target));
    return size;
  } catch (error) {
    await unlink(target).catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
}
export async function storeFile(key: string, filename: string, mime: string, publicAccess = false) {
  if (isR2()) return r2StoreFile(key, filename, mime, publicAccess);
  const target = storagePath(key);
  await mkdir(path.dirname(target), { recursive: true });
  if (path.resolve(filename) !== target) await copyFile(filename, target);
  return key;
}
export async function downloadFile(key: string, filename: string) {
  await mkdir(path.dirname(filename), { recursive: true });
  if (!isR2()) { await copyFile(storagePath(key), filename); return; }
  await pipeline(Readable.fromWeb(await r2Read(key) as never), createWriteStream(filename));
}
export async function publicCopy(key: string, publicPath: string, mime: string) {
  if (!isR2()) return key;
  return r2Copy(key, publicPath, mime);
}
export async function removeStored(key: string, publicAccess = false) {
  if (isR2()) await r2Remove(key, publicAccess);
  else await unlink(storagePath(key)).catch(error => { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; });
}
export async function sourceSize(key: string) {
  return isR2() ? await r2Size(key) : (await stat(storagePath(key))).size;
}
export async function readStored(key: string) {
  if (!isR2()) return readFile(storagePath(key));
  return Buffer.from(await new Response(await r2Read(key)).arrayBuffer());
}
