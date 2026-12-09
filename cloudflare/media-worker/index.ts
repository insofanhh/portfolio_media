import { DurableObject } from "cloudflare:workers";
import { authorizedServiceRequest, ensureProcessor, type ProcessorEnv } from "./runner-policy";

interface MediaServiceEnv extends ProcessorEnv {
  MEDIA_RUNNER: DurableObjectNamespace<MediaRunner>;
}

export class MediaRunner extends DurableObject<MediaServiceEnv> {
  private starting: Promise<{ enabled: boolean; running: boolean }> | undefined;
  private monitoring: Promise<void> | undefined;

  constructor(ctx: DurableObjectState, env: MediaServiceEnv) {
    super(ctx, env);
    if (ctx.container?.running && env.MEDIA_CONTAINER_ENABLED === "true") this.observeExit();
  }

  ensureRunning() {
    this.starting ??= this.start().finally(() => { this.starting = undefined; });
    return this.starting;
  }

  status() { return { enabled: this.env.MEDIA_CONTAINER_ENABLED === "true", running: this.ctx.container?.running ?? false }; }

  private async start() {
    const container = this.ctx.container;
    if (!container) throw new Error("Media processor container binding is missing.");
    const result = await ensureProcessor(container, this.ctx.storage, this.env);
    if (result.enabled) this.observeExit();
    return result;
  }

  private observeExit() {
    if (this.monitoring) return;
    this.monitoring = this.ctx.container!.monitor()
      .then(() => { console.log("[media-service] processor exited"); })
      .catch(() => { console.error("[media-service] processor stopped unexpectedly; scheduling restart"); })
      .finally(async () => {
        this.monitoring = undefined;
        if (this.env.MEDIA_CONTAINER_ENABLED === "true") await this.ctx.storage.setAlarm(Date.now() + 15_000);
      });
    this.ctx.waitUntil(this.monitoring);
  }

  async alarm() { await this.ensureRunning(); }
}

export default {
  async fetch(request: Request, env: MediaServiceEnv): Promise<Response> {
    if (!await authorizedServiceRequest(request, env.WORKER_SECRET)) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const runner = env.MEDIA_RUNNER.getByName("processor");
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path === "/status") return Response.json(await runner.status());
    if (request.method === "POST" && path === "/wake") {
      const status = await runner.ensureRunning();
      return Response.json(status, { status: status.enabled ? 202 : 409 });
    }
    return new Response("Not found", { status: 404 });
  },
  async scheduled(_controller: ScheduledController, env: MediaServiceEnv) {
    await env.MEDIA_RUNNER.getByName("processor").ensureRunning();
  },
} satisfies ExportedHandler<MediaServiceEnv>;
