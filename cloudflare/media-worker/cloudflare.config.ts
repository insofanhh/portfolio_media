import { bindings, defineConfig, defineContainer, exports, triggers } from "cf/config";
import site from "../../cloudflare.settings.json" with { type: "json" };
import settings from "./settings.json" with { type: "json" };

const name = `${site.workerName}-media-worker`;
const processor = defineContainer({
  name: `${site.workerName}-media-processor`,
  schedulingPolicy: "durable-object",
  images: { base: { dockerfile: "../../Dockerfile.cloudflare-worker", buildContext: "../.." } },
  observability: { logs: { enabled: true } },
});

export default defineConfig({
  accountId: site.accountId,
  worker: {
    name,
    entrypoint: "./index.ts",
    compatibilityDate: "2026-12-09",
    previewUrls: false,
    observability: { enabled: true },
    triggers: settings.enabled ? [triggers.scheduled({ schedule: "* * * * *" })] : [],
    env: {
      MEDIA_RUNNER: bindings.durableObject({ worker: name, exportName: "MediaRunner" }),
      MEDIA_CONTAINER_ENABLED: bindings.text(String(settings.enabled)),
      MEDIA_CONTAINER_INSTANCE: bindings.text(settings.instance),
      APP_URL: bindings.text(site.appUrl),
      R2_ACCOUNT_ID: bindings.text(site.accountId),
      R2_PRIVATE_BUCKET: bindings.text(site.privateBucket),
      R2_PUBLIC_BUCKET: bindings.text(site.publicBucket),
      R2_PUBLIC_BASE_URL: bindings.text(site.publicMediaUrl),
      DATABASE_URL: bindings.secret(),
      R2_ACCESS_KEY_ID: bindings.secret(),
      R2_SECRET_ACCESS_KEY: bindings.secret(),
      WORKER_SECRET: bindings.secret(),
    },
    exports: { MediaRunner: exports.durableObject({ storage: "sqlite", container: processor }) },
  },
  containers: [processor],
});
