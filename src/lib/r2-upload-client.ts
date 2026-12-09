import { api } from "./client-api";

export async function uploadToR2(file: File, sessionId: string, signal: AbortSignal, progress: (percent: number) => void) {
  const endpoint = "/api/admin/uploads/r2";
  const control = <T>(data: object) => api<T>(endpoint, { method: "POST", body: JSON.stringify({ ...data, sessionId }), signal });
  const result = await control<{ completed?: boolean; uploadId: string; partSize: number }>({ action: "begin" });
  if (result.completed) { progress(100); return; }
  const { uploadId, partSize } = result;
  let completing = false;
  try {
    for (let offset = 0, part = 1; offset < file.size; offset += partSize, part++) {
      signal.throwIfAborted();
      const chunk = file.slice(offset, Math.min(file.size, offset + partSize));
      const { url } = await control<{ url: string }>({ action: "part", uploadId, part });
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const abort = () => xhr.abort();
        const cleanup = () => signal.removeEventListener("abort", abort);
        xhr.open("PUT", url);
        xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.min(99, Math.round((offset + event.loaded) / file.size * 100))); };
        xhr.onload = () => { cleanup(); if (xhr.status >= 200 && xhr.status < 300) resolve(); else reject(new Error("R2 từ chối upload. Kiểm tra CORS của bucket và thử lại.")); };
        xhr.onerror = () => { cleanup(); reject(new Error("Mất kết nối tới R2. Hãy thử lại.")); };
        xhr.onabort = () => { cleanup(); reject(new DOMException("Đã hủy upload", "AbortError")); };
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) { cleanup(); reject(new DOMException("Đã hủy upload", "AbortError")); return; }
        xhr.send(chunk);
      });
    }
    completing = true;
    await control({ action: "complete", uploadId });
    progress(100);
  } catch (error) {
    // Do not abort an upload whose completion may already have committed.
    if (!completing) await api(endpoint, { method: "POST", body: JSON.stringify({ action: "abort", sessionId, uploadId }) }).catch(() => {});
    throw error;
  }
}
