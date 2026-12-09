import { api } from "./client-api";
import { PartUploadError, transferParts } from "./multipart-transfer";

export async function uploadToR2(file: File, sessionId: string, signal: AbortSignal, progress: (percent: number) => void) {
  const endpoint = "/api/admin/uploads/r2";
  const control = <T>(data: object) => api<T>(endpoint, { method: "POST", body: JSON.stringify({ ...data, sessionId }), signal });
  const result = await control<{ completed?: boolean; uploadId: string; partSize: number }>({ action: "begin" });
  if (result.completed) { progress(100); return; }
  const { uploadId, partSize } = result;
  let completing = false;
  try {
    await transferParts({ size: file.size, partSize, signal, progress, send: async (part, start, end, partSignal, partProgress) => {
      const chunk = file.slice(start, end);
      const { url } = await api<{ url: string }>(endpoint, { method: "POST", body: JSON.stringify({ action: "part", sessionId, uploadId, part }), signal: partSignal });
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const abort = () => xhr.abort();
        const cleanup = () => partSignal.removeEventListener("abort", abort);
        xhr.open("PUT", url);
        xhr.timeout = 180_000;
        xhr.upload.onprogress = event => { if (event.lengthComputable) partProgress(event.loaded); };
        xhr.onload = () => { cleanup(); if (xhr.status >= 200 && xhr.status < 300) resolve(); else reject(new PartUploadError("R2 từ chối upload. Kiểm tra CORS của bucket và thử lại.", xhr.status === 408 || xhr.status === 429 || xhr.status >= 500)); };
        xhr.onerror = () => { cleanup(); reject(new PartUploadError("Mất kết nối tới R2. Hãy thử lại.")); };
        xhr.ontimeout = () => { cleanup(); reject(new PartUploadError("Upload bị gián đoạn quá lâu. Hãy kiểm tra kết nối.")); };
        xhr.onabort = () => { cleanup(); reject(new DOMException("Đã hủy upload", "AbortError")); };
        partSignal.addEventListener("abort", abort, { once: true });
        if (partSignal.aborted) { cleanup(); reject(new DOMException("Đã hủy upload", "AbortError")); return; }
        xhr.send(chunk);
      });
    } });
    completing = true;
    await control({ action: "complete", uploadId });
    progress(100);
  } catch (error) {
    // Do not abort an upload whose completion may already have committed.
    if (!completing) await api(endpoint, { method: "POST", body: JSON.stringify({ action: "abort", sessionId, uploadId }) }).catch(() => {});
    throw error;
  }
}
