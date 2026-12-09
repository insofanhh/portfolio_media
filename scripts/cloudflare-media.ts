import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const cwd = resolve(root, "cloudflare/media-worker");
const action = process.argv[2];
if (!["build", "deploy"].includes(action)) throw new Error("Use build or deploy.");
if (action === "deploy") {
  const settings = JSON.parse(await readFile(resolve(cwd, "settings.json"), "utf8")) as { enabled: boolean };
  if (!settings.enabled || process.env.ALLOW_PAID_MEDIA_DEPLOY !== "1") {
    throw new Error("Media Containers are not activated. Review Workers Paid billing first; explicitly enable settings.json and ALLOW_PAID_MEDIA_DEPLOY=1 before deploying.");
  }
}

async function run(filename: string, args: string[]) {
  await new Promise<void>((resolveRun, reject) => {
    const child = spawn(process.execPath, [resolve(root, filename), ...args], { cwd, stdio: "inherit", windowsHide: true });
    child.on("error", reject);
    child.on("exit", code => code === 0 ? resolveRun() : reject(new Error(`Media service command failed (${code}).`)));
  });
}
await run("node_modules/vite/bin/vite.js", ["build"]);
if (action === "deploy") await run("node_modules/cf/bin/cf", ["deploy", "--prebuilt"]);
