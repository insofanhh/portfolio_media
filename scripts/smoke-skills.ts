import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { defaultSettings, type Settings } from "../src/lib/types";

// This script temporarily edits settings; never run it against production.
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(process.env.DATABASE_URL!).hostname));
const base = process.env.APP_URL!;
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
assert.equal(process.env.STORAGE_DRIVER, "local");
const { db } = await import("../src/lib/db");
const previous = await db.siteSettings.findUnique({ where: { id: "site" } });
const initial = { ...defaultSettings, ...(previous?.data as Partial<Settings> || {}) };
const marker = `skills-qa-${randomUUID().slice(0, 8)}`;
let cookie = "";
async function call(path: string, method = "GET", data?: unknown) {
  return fetch(new URL(path, base), { method, headers: { Origin: base, ...(cookie ? { Cookie: cookie } : {}), ...(data === undefined ? {} : { "Content-Type": "application/json" }) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), redirect: "manual" });
}
async function expect(response: Response, status: number) {
  const text = await response.text(); assert.equal(response.status, status, text.slice(0, 300));
}
async function storedSkills() {
  return ((await db.siteSettings.findUniqueOrThrow({ where: { id: "site" } })).data as { skills: unknown }).skills;
}
try {
  const login = await call("/api/auth/login", "POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().find(value => value.startsWith("frame_session="))!.split(";")[0];
  await login.body?.cancel();
  const skills = [
    { id: "qa-photo", title: `${marker} photo`, description: "Bố cục & ánh sáng", icon: "camera" },
    { id: "qa-edit", title: `${marker} editing`, description: "", icon: "scissors" },
  ];
  const settings = { ...initial, heroProjectId: "", skills };
  await expect(await call("/api/admin/settings", "PUT", settings), 200);
  assert.deepEqual(await storedSkills(), skills);
  for (const path of ["/", "/about"]) {
    const html = await (await call(path)).text();
    assert.ok(html.includes('aria-label="Kỹ năng"'));
    assert.ok(html.includes(skills[0].title)); assert.ok(html.includes(skills[1].title));
    assert.ok(html.indexOf(skills[0].title) < html.indexOf(skills[1].title));
  }
  for (const invalid of [[{ ...skills[0], icon: "invalid" }], [skills[0], skills[0]]]) {
    await expect(await call("/api/admin/settings", "PUT", { ...settings, skills: invalid }), 400);
    assert.deepEqual(await storedSkills(), skills);
  }
  const { skills: omitted, ...legacy } = settings;
  assert.ok(omitted.length);
  await expect(await call("/api/admin/settings", "PUT", legacy), 200);
  assert.deepEqual(await storedSkills(), skills);
  const reordered = [...skills].reverse();
  await expect(await call("/api/admin/settings", "PUT", { ...settings, skills: reordered }), 200);
  assert.deepEqual(await storedSkills(), reordered);
  await expect(await call("/api/admin/settings", "PUT", { ...settings, skills: [] }), 200);
  for (const path of ["/", "/about"]) assert.ok(!(await (await call(path)).text()).includes('aria-label="Kỹ năng"'));
  console.log("PASS: skills persist, render publicly in order, reject invalid data, survive legacy saves, reorder and hide when empty.");
} finally {
  if (cookie) {
    await expect(await call("/api/admin/settings", "PUT", initial), 200);
    // Restore the exact original JSON, including whether the field existed.
    if (previous) await db.siteSettings.update({ where: { id: "site" }, data: { data: previous.data ?? Prisma.JsonNull } });
    else await db.siteSettings.deleteMany({ where: { id: "site" } });
    await expect(await call("/api/auth/logout", "POST"), 200);
  }
  await db.$disconnect();
}
