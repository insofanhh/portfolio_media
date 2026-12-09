export interface ProcessorEnv {
  MEDIA_CONTAINER_ENABLED: string;
  MEDIA_CONTAINER_INSTANCE: string;
  APP_URL: string;
  R2_ACCOUNT_ID: string;
  R2_PRIVATE_BUCKET: string;
  R2_PUBLIC_BUCKET: string;
  R2_PUBLIC_BASE_URL: string;
  DATABASE_URL: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  WORKER_SECRET: string;
}

export interface ProcessorContainer {
  running: boolean;
  images: Record<string, string>;
  start(options: { image: string; instance: "standard-2"; enableInternet: boolean; env: Record<string, string> }): void;
  setInactivityTimeout(milliseconds: number): Promise<void>;
}
export interface ProcessorAlarms {
  setAlarm(time: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}

export function containerEnvironment(env: ProcessorEnv): Record<string, string> {
  const names = ["DATABASE_URL", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "WORKER_SECRET", "APP_URL", "R2_ACCOUNT_ID", "R2_PRIVATE_BUCKET", "R2_PUBLIC_BUCKET", "R2_PUBLIC_BASE_URL"] as const;
  const values: Record<string, string> = {};
  for (const name of names) {
    if (!env[name]?.trim()) throw new Error(`Missing media service binding: ${name}`);
    values[name] = env[name];
  }
  return { ...values, NODE_ENV: "production", DATABASE_DRIVER: "tidb", STORAGE_DRIVER: "r2", DEPLOYMENT_PLATFORM: "cloudflare", MEDIA_WORKER_MODE: "poll", FFMPEG_THREADS: "2", MALLOC_ARENA_MAX: "2" };
}

export async function ensureProcessor(container: ProcessorContainer, alarms: ProcessorAlarms, env: ProcessorEnv, now = Date.now()) {
  if (env.MEDIA_CONTAINER_ENABLED !== "true") {
    await alarms.deleteAlarm();
    return { enabled: false, running: container.running };
  }
  if (env.MEDIA_CONTAINER_INSTANCE !== "standard-2") throw new Error("Review memory, disk and pricing before changing the media instance size.");
  // One fixed Durable Object owns this process. Repeated cron/alarm/wake calls reuse it.
  await alarms.setAlarm(now + 60_000);
  if (!container.running) {
    container.start({ image: container.images.base, instance: "standard-2", enableInternet: true, env: containerEnvironment(env) });
  }
  // Cron/alarm calls renew this timeout. A stopped controller cannot leave an orphan indefinitely.
  await container.setInactivityTimeout(180_000);
  return { enabled: true, running: container.running };
}

export async function authorizedServiceRequest(request: Request, secret: string) {
  const actual = request.headers.get("authorization");
  if (!secret || !actual?.startsWith("Bearer ")) return false;
  const encoder = new TextEncoder();
  const [expected, received] = await Promise.all([secret, actual.slice(7)].map(value => crypto.subtle.digest("SHA-256", encoder.encode(value))));
  const left = new Uint8Array(expected), right = new Uint8Array(received);
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}
