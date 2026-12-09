import { CreateMultipartUploadCommand, UploadPartCommand, ListPartsCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand, type Part } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { r2Bucket, r2Client } from "./r2";

export const uploadPartSize = 8 * 1024 ** 2;
export function expectedPartBytes(size: number, part: number) {
  const count = Math.ceil(size / uploadPartSize);
  if (!Number.isSafeInteger(part) || part < 1 || part > count) throw new Error("Phần upload không hợp lệ.");
  return Math.min(uploadPartSize, size - (part - 1) * uploadPartSize);
}
export function completedParts(parts: Part[], size: number) {
  if (parts.length !== Math.ceil(size / uploadPartSize) || parts.some((part, index) => !part.ETag || part.PartNumber !== index + 1 || part.Size !== expectedPartBytes(size, index + 1))) {
    throw new Error("Tệp upload thiếu phần hoặc không khớp dung lượng đã đăng ký.");
  }
  return parts.map(part => ({ ETag: part.ETag, PartNumber: part.PartNumber }));
}
export async function beginR2Upload(key: string, mime: string) {
  const result = await r2Client().send(new CreateMultipartUploadCommand({ Bucket: r2Bucket(), Key: key, ContentType: mime, CacheControl: "private, no-store" }));
  if (!result.UploadId) throw new Error("Không tạo được phiên upload R2.");
  return result.UploadId;
}
export async function signR2Part(key: string, uploadId: string, part: number, bytes: number) {
  return getSignedUrl(r2Client(), new UploadPartCommand({ Bucket: r2Bucket(), Key: key, UploadId: uploadId, PartNumber: part, ContentLength: bytes }), { expiresIn: 600 });
}
export async function completeR2Upload(key: string, uploadId: string, size: number) {
  const client = r2Client();
  // At most 256 parts for the default 2 GiB limit. Never trust client-supplied ETags/sizes.
  const listed = await client.send(new ListPartsCommand({ Bucket: r2Bucket(), Key: key, UploadId: uploadId }));
  if (listed.IsTruncated) throw new Error("Tệp vượt số phần hỗ trợ.");
  const parts = completedParts(listed.Parts || [], size);
  await client.send(new CompleteMultipartUploadCommand({ Bucket: r2Bucket(), Key: key, UploadId: uploadId, MultipartUpload: { Parts: parts } }));
}
export async function abortR2Upload(key: string, uploadId: string) {
  await r2Client().send(new AbortMultipartUploadCommand({ Bucket: r2Bucket(), Key: key, UploadId: uploadId }));
}
