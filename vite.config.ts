import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { responseStoreAdapter } from "@vinext/cloudflare/cache/response-store-adapter";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // Prisma's Node entry reads its compiler WASM from disk. Workers must bundle it.
  resolve: { alias: [{ find: /^@prisma\/client$/, replacement: fileURLToPath(new URL("./node_modules/.prisma/client/wasm.js", import.meta.url)) }] },
  build: { reportCompressedSize: false },
  plugins: [
    vinext({
      cache: responseStoreAdapter({ mode: "self-contained" }),
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
