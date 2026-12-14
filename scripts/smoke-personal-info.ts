import "dotenv/config";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { defaultSettings, type Settings } from "../src/lib/types";

// Temporarily changes settings: only a local database and local app are allowed.
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(process.env.DATABASE_URL!).hostname));
const base = process.env.APP_URL!;
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
assert.equal(process.env.STORAGE_DRIVER, "local");
const { db } = await import("../src/lib/db");
const previous = await db.siteSettings.findUnique({ where: { id: "site" } });
const initial = { ...defaultSettings, ...(previous?.data as Partial<Settings> || {}) };
let cookie = "";
async function call(path: string, method = "GET", data?: unknown) {
  return fetch(new URL(path, base), { method, headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...(data === undefined ? {} : { "Content-Type": "application/json" }) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), redirect: "manual" });
}
async function save(data: unknown, status = 200) {
  const response = await call("/api/admin/settings", "PUT", data);
  assert.equal(response.status, status, await response.text());
}
async function storedBirthday() {
  return ((await db.siteSettings.findUniqueOrThrow({ where: { id: "site" } })).data as Record<string, unknown>).dateOfBirth;
}
try {
  const login = await call("/api/auth/login", "POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().find(value => value.startsWith("frame_session="))!.split(";")[0];
  await login.body?.cancel();
  const settings = { ...initial, heroProjectId: "", dateOfBirth: "2000-02-29" };
  await save(settings);
  assert.equal(await storedBirthday(), settings.dateOfBirth);
  const html = await (await call("/about")).text();
  assert.ok(html.includes('<time dateTime="2000-02-29">29/02/2000</time>') || html.includes('<time datetime="2000-02-29">29/02/2000</time>'));
  const admin = await (await call("/admin/settings")).text();
  assert.ok(admin.includes('type="date"'));
  assert.ok(admin.includes('value="2000-02-29"'));
  await save({ ...settings, dateOfBirth: "2001-02-29" }, 400);
  assert.equal(await storedBirthday(), settings.dateOfBirth);
  const { dateOfBirth: omitted, ...legacy } = settings;
  assert.ok(omitted);
  await save(legacy);
  assert.equal(await storedBirthday(), settings.dateOfBirth);
  await save({ ...settings, dateOfBirth: "" });
  assert.equal(await storedBirthday(), "");
  assert.ok(!(await (await call("/about")).text()).includes("29/02/2000"));
  console.log("PASS: birthday saves, renders DD/MM/YYYY, rejects invalid dates, survives legacy saves and clears.");
} finally {
  try {
    if (cookie) {
      await save(initial);
      if (previous) await db.siteSettings.update({ where: { id: "site" }, data: { data: previous.data ?? Prisma.JsonNull } });
      else await db.siteSettings.deleteMany({ where: { id: "site" } });
      await (await call("/api/auth/logout", "POST")).body?.cancel();
    }
  } finally { await db.$disconnect(); }
}
