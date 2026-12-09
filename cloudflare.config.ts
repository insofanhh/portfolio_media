import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersResponseStoreSelfContainedConfig } from "@vinext/cloudflare/cache/config";
import settings from "./cloudflare.settings.json" with { type: "json" };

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
      MEDIA_WORKER_MODE: bindings.text("poll"),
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
