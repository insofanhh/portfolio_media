import { config } from "dotenv";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const [filename, command, ...args] = process.argv.slice(2);
if (!filename || !command || !/^[a-zA-Z0-9:_-]+$/.test(command)) throw new Error("Dùng: npm run with-env -- .local/cloudflare.env <npm-script> [args]");
const loaded = config({ path: resolve(filename), override: true, quiet: true });
if (loaded.error) throw new Error("Không đọc được file môi trường đã chọn.");
// Run npm via its JS entrypoint, without a shell or interpolated command string.
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Chạy helper qua npm run with-env.");
const child = spawn(process.execPath, [npmCli, "run", command, "--", ...args], { stdio: "inherit", env: process.env, windowsHide: true });
child.on("exit", code => { process.exitCode = code ?? 1; });
child.on("error", () => { console.error("Không khởi động được lệnh."); process.exitCode = 1; });
