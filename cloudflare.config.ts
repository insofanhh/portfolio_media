import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersResponseStoreSelfContainedConfig } from "@vinext/cloudflare/cache/config";
import settings from "./cloudflare.settings.json" with { type: "json" };
import mediaWorker from "./cloud-run.settings.json" with { type: "json" };

if (mediaWorker.enabled && !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(mediaWorker.projectId)) throw new Error("Set the verified Google Cloud Project ID before enabling Cloud Run dispatch.");

const cache = await createWorkersResponseStoreSelfContainedConfig({
  worker: settings.workerName,
  bucket: `${settings.workerName}-response-store-cache-bodies`,
});

export default defineConfig(({ mode }) => ({
  ...(settings.accountId ? { accountId: settings.accountId } : {}),
  worker: defineWorker({
    ...cache,
    name: settings.workerName,
    previewUrls: false,
    observability: { enabled: true, logs: { enabled: true } },
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-09",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
      DEPLOYMENT_PLATFORM: bindings.text("cloudflare"),
      DATABASE_DRIVER: bindings.text("tidb"),
      STORAGE_DRIVER: bindings.text("r2"),
      MEDIA_WORKER_MODE: bindings.text(mediaWorker.enabled ? "cloud-run" : "poll"),
      ...(mediaWorker.enabled ? {
        GOOGLE_CLOUD_PROJECT: bindings.text(mediaWorker.projectId),
        GOOGLE_CLOUD_REGION: bindings.text(mediaWorker.region),
        MEDIA_WORKER_JOB: bindings.text(mediaWorker.jobName),
        GCP_SERVICE_ACCOUNT_JSON: bindings.secret(),
      } : {}),
      APP_URL: bindings.text(mode === "preview-local" || mode === "development" ? "http://127.0.0.1:3001" : settings.appUrl),
      R2_ACCOUNT_ID: bindings.text(settings.accountId),
      R2_PRIVATE_BUCKET: bindings.text(settings.privateBucket),
      R2_PUBLIC_BUCKET: bindings.text(settings.publicBucket),
      R2_PUBLIC_BASE_URL: bindings.text(settings.publicMediaUrl),
      DATABASE_URL: bindings.secret(),
      R2_ACCESS_KEY_ID: bindings.secret(),
      R2_SECRET_ACCESS_KEY: bindings.secret(),
      WORKER_SECRET: bindings.secret(),
    },
  }),
}));
