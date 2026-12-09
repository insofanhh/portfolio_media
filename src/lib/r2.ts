import { S3Client, GetObjectCommand, HeadObjectCommand, CopyObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { FetchHttpHandler } from "@smithy/fetch-http-handler";
import { requiredEnv } from "./env";

export function r2Client() {
  return new S3Client({ region: "auto", endpoint: `https://${requiredEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"), secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY") },
    requestHandler: new FetchHttpHandler(), requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED" });
}
export const r2Bucket = (publicAccess = false) => requiredEnv(publicAccess ? "R2_PUBLIC_BUCKET" : "R2_PRIVATE_BUCKET");
export function r2PublicUrl(key: string) {
  return `${requiredEnv("R2_PUBLIC_BASE_URL").replace(/\/$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}
export function r2ObjectKey(key: string, publicAccess = false) {
  if (!/^https?:\/\//.test(key)) return key;
  const base = new URL(requiredEnv("R2_PUBLIC_BASE_URL"));
  const url = new URL(key), prefix = base.pathname.replace(/\/$/, "") + "/";
  if (!publicAccess || url.origin !== base.origin || !url.pathname.startsWith(prefix)) throw new Error("Object không thuộc kho R2 hiện tại. Hãy chạy migration media trước.");
  return decodeURIComponent(url.pathname.slice(prefix.length));
}
export async function r2Read(key: string, range?: { start: number; end: number }) {
  const result = await r2Client().send(new GetObjectCommand({ Bucket: r2Bucket(), Key: r2ObjectKey(key), ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}) }));
  if (!result.Body) throw new Error("Không đọc được tệp R2.");
  return result.Body.transformToWebStream();
}
export async function r2Size(key: string) {
  const result = await r2Client().send(new HeadObjectCommand({ Bucket: r2Bucket(), Key: r2ObjectKey(key) }));
  return result.ContentLength || 0;
}
export async function r2Remove(key: string, publicAccess = false) {
  await r2Client().send(new DeleteObjectCommand({ Bucket: r2Bucket(publicAccess), Key: r2ObjectKey(key, publicAccess) }));
}
export async function r2Copy(key: string, publicPath: string, mime: string) {
  const source = `${r2Bucket()}/${r2ObjectKey(key).split("/").map(encodeURIComponent).join("/")}`;
  await r2Client().send(new CopyObjectCommand({ Bucket: r2Bucket(true), Key: publicPath, CopySource: source,
    ContentType: mime, CacheControl: "public, max-age=31536000, immutable", MetadataDirective: "REPLACE" }));
  return r2PublicUrl(publicPath);
}
export async function r2StoreFile(key: string, filename: string, mime: string, publicAccess = false) {
  const { createReadStream } = await import("node:fs");
  const { stat } = await import("node:fs/promises");
  const { Upload } = await import("@aws-sdk/lib-storage");
  // Node worker only: bounded multipart buffers, never an entire video in RAM.
  await new Upload({ client: r2Client(), queueSize: 2, partSize: 8 * 1024 ** 2,
    params: { Bucket: r2Bucket(publicAccess), Key: key, Body: createReadStream(filename), ContentLength: (await stat(filename)).size,
      ContentType: mime, CacheControl: publicAccess ? "public, max-age=31536000, immutable" : "private, no-store" } }).done();
  return publicAccess ? r2PublicUrl(key) : key;
}
