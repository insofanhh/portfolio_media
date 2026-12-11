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
async function storedList(field: "skills" | "equipment" | "applications" = "skills") {
  return ((await db.siteSettings.findUniqueOrThrow({ where: { id: "site" } })).data as Record<string, unknown>)[field];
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
  const equipment = [
    { id: "qa-camera", title: `${marker} camera`, description: "Máy ảnh kiểm thử", icon: "camera" },
    { id: "qa-mic", title: `${marker} microphone`, description: "", icon: "mic" },
  ];
  const applications = [{ id: "qa-app", title: `${marker} editor`, description: "Dựng & chỉnh màu", icon: "monitor" }];
  const settings = { ...initial, heroProjectId: "", skills, equipment, applications };
  await expect(await call("/api/admin/settings", "PUT", settings), 200);
  for (const field of ["skills", "equipment", "applications"] as const) assert.deepEqual(await storedList(field), settings[field]);
  for (const path of ["/", "/about"]) {
    const html = await (await call(path)).text();
    assert.ok(html.includes('aria-label="Kỹ năng"'));
    assert.ok(html.includes(skills[0].title)); assert.ok(html.includes(skills[1].title));
    assert.ok(html.indexOf(skills[0].title) < html.indexOf(skills[1].title));
    if (path === "/about") {
      assert.ok(html.includes('aria-label="Thiết bị &amp; Ứng dụng"'));
      assert.ok(html.includes(equipment[0].title)); assert.ok(html.includes(applications[0].title));
      assert.ok(html.indexOf(skills[0].title) < html.indexOf(equipment[0].title));
    } else {
      assert.ok(!html.includes('aria-label="Thiết bị &amp; Ứng dụng"'));
      assert.ok(!html.includes(equipment[0].title)); assert.ok(!html.includes(applications[0].title));
    }
  }
  for (const invalid of [[{ ...skills[0], icon: "invalid" }], [skills[0], skills[0]]]) {
    await expect(await call("/api/admin/settings", "PUT", { ...settings, skills: invalid }), 400);
    assert.deepEqual(await storedList(), skills);
  }
  for (const [field, invalid] of [["equipment", [{ ...equipment[0], icon: "invalid" }]], ["applications", [applications[0], applications[0]]]] as const) {
    await expect(await call("/api/admin/settings", "PUT", { ...settings, [field]: invalid }), 400);
    assert.deepEqual(await storedList(field), settings[field]);
  }
  const { skills: omitted, equipment: omittedEquipment, applications: omittedApplications, ...legacy } = settings;
  assert.ok(omitted.length && omittedEquipment.length && omittedApplications.length);
  await expect(await call("/api/admin/settings", "PUT", legacy), 200);
  for (const field of ["skills", "equipment", "applications"] as const) assert.deepEqual(await storedList(field), settings[field]);
  const reordered = [...skills].reverse();
  await expect(await call("/api/admin/settings", "PUT", { ...settings, skills: reordered, equipment: [...equipment].reverse() }), 200);
  assert.deepEqual(await storedList(), reordered);
  assert.deepEqual(await storedList("equipment"), [...equipment].reverse());
  await expect(await call("/api/admin/settings", "PUT", { ...settings, applications: [] }), 200);
  for (const path of ["/", "/about"]) {
    const html = await (await call(path)).text();
    assert.equal(html.includes('aria-label="Thiết bị &amp; Ứng dụng"'), path === "/about");
    assert.ok(!html.includes('aria-label="Ứng dụng"'));
  }
  await expect(await call("/api/admin/settings", "PUT", { ...settings, skills: [], equipment: [], applications: [] }), 200);
  for (const path of ["/", "/about"]) {
    const html = await (await call(path)).text();
    assert.ok(!html.includes('aria-label="Kỹ năng"'));
    assert.ok(!html.includes('aria-label="Thiết bị &amp; Ứng dụng"'));
  }
  console.log("PASS: skills/equipment/applications persist, render in order, reject invalid data, survive legacy saves and hide empty groups.");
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
