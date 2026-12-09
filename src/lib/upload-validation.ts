import { limits } from "./env";
import { HttpError } from "./http-error";

export const allowedMimes = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"];
export function validateUpload(mime: string, size: number) {
  if (!allowedMimes.includes(mime)) throw new HttpError(400, "Dùng JPEG, PNG, WebP, MP4, MOV hoặc WebM. Chuyển HEIC sang JPEG trước khi upload.");
  const maximum = mime.startsWith("image/") ? limits.image : limits.video;
  if (!Number.isSafeInteger(size) || size <= 0 || size > maximum) throw new HttpError(400, "Tệp vượt quá giới hạn dung lượng.");
  return maximum;
}
