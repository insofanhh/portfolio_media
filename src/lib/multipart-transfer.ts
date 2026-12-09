export class PartUploadError extends Error {
  constructor(message: string, public retryable = true) { super(message); }
}

export function abortableDelay(milliseconds: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

interface TransferOptions {
  size: number;
  partSize: number;
  signal: AbortSignal;
  progress: (percent: number) => void;
  send: (part: number, start: number, end: number, signal: AbortSignal, progress: (bytes: number) => void) => Promise<void>;
  concurrency?: number;
  attempts?: number;
  wait?: typeof abortableDelay;
}

export async function transferParts({ size, partSize, signal, progress, send, concurrency = 3, attempts = 3, wait = abortableDelay }: TransferOptions) {
  if (!Number.isSafeInteger(size) || size <= 0 || !Number.isSafeInteger(partSize) || partSize <= 0 || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 6 || !Number.isInteger(attempts) || attempts < 1 || attempts > 5) throw new Error("Invalid multipart transfer settings.");
  signal.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal.addEventListener("abort", abort, { once: true });
  const count = Math.ceil(size / partSize), uploaded = new Array<number>(count).fill(0);
  let next = 0, firstError: unknown, lastPercent = -1;
  const report = (index: number, bytes: number) => {
    if (controller.signal.aborted) return;
    uploaded[index] = Math.max(uploaded[index], Math.min(bytes, Math.min(partSize, size - index * partSize)));
    const percent = Math.min(99, Math.floor(uploaded.reduce((sum, value) => sum + value, 0) / size * 100));
    if (percent > lastPercent) { lastPercent = percent; progress(percent); }
  };
  async function runner() {
    while (!controller.signal.aborted) {
      const index = next++;
      if (index >= count) return;
      const start = index * partSize, end = Math.min(size, start + partSize);
      for (let attempt = 0; attempt < attempts; attempt++) {
        try {
          controller.signal.throwIfAborted();
          await send(index + 1, start, end, controller.signal, bytes => report(index, bytes));
          report(index, end - start);
          break;
        } catch (error) {
          if (controller.signal.aborted) throw error;
          if ((error instanceof PartUploadError && !error.retryable) || attempt + 1 === attempts) throw error;
          await wait(500 * 2 ** attempt, controller.signal);
        }
      }
    }
  }
  try {
    const results = await Promise.allSettled(Array.from({ length: Math.min(concurrency, count) }, async () => {
      try { await runner(); } catch (error) { if (!controller.signal.aborted) { firstError = error; controller.abort(error); } throw error; }
    }));
    signal.throwIfAborted();
    const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failed) throw firstError ?? failed.reason;
  } finally { signal.removeEventListener("abort", abort); }
}
