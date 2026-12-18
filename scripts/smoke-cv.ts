import "dotenv/config";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { Prisma } from "@prisma/client";
import { defaultSettings, type Settings } from "../src/lib/types";
import { defaultCv, type CvDocument } from "../src/lib/cv";
import { createCvPdf } from "../src/lib/cv-pdf";

// Temporary data is restricted to the project's local database and app.
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(process.env.DATABASE_URL!).hostname));
const base = process.env.APP_URL!;
assert.ok(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
assert.equal(process.env.STORAGE_DRIVER, "local");
const { db } = await import("../src/lib/db");
const previous = await db.siteSettings.findUnique({ where: { id: "site" } });
const initial = { ...defaultSettings, ...(previous?.data as Partial<Settings> || {}) };
let cookie = "";
async function call(path: string, method = "GET", data?: unknown, authenticated = true) {
  return fetch(new URL(path, base), { method, headers: { Origin: base, ...(authenticated && cookie ? { Cookie: cookie } : {}), ...(data === undefined ? {} : { "Content-Type": "application/json" }) }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), redirect: "manual" });
}
async function save(data: unknown, status = 200) {
  const response = await call("/api/admin/settings", "PUT", data);
  assert.equal(response.status, status, await response.text());
}
async function cvData(): Promise<CvDocument> {
  const response = await call("/api/cv", "GET", undefined, false);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  return response.json();
}
try {
  const login = await call("/api/auth/login", "POST", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  assert.equal(login.status, 200);
  cookie = login.headers.getSetCookie().find(value => value.startsWith("frame_session="))!.split(";")[0];
  await login.body?.cancel();
  const cv = { ...defaultCv(), summary: "Hồ sơ kiểm thử CV tiếng Việt. Không phải dữ liệu cá nhân thực tế.", headline: "Photo & Videographer", experience: [{ id: "cv-qa", title: "Videographer / Photographer", subtitle: "Đơn vị kiểm thử", period: "2024 - Hiện tại", description: "- Lên ý tưởng và chuẩn bị ánh sáng cho sản phẩm.\n- Quay, dựng và hoàn thiện hình ảnh theo nội dung đã thống nhất." }], education: [{ id: "edu-qa", title: "Chuyên ngành truyền thông", subtitle: "Cơ sở đào tạo kiểm thử", period: "2020 - 2024", description: "" }], certifications: [{ id: "cert-qa", title: "Khóa học sản xuất video", subtitle: "Đơn vị đào tạo kiểm thử", period: "2025", description: "Ánh sáng, âm thanh và hậu kỳ." }], languages: "Tiếng Việt: Bản ngữ\nTiếng Anh: Giao tiếp công việc", achievements: "Tác phẩm được lựa chọn trong chương trình kiểm thử.", includeDateOfBirth: true };
  const settings = { ...initial, heroProjectId: "", dateOfBirth: "2000-02-29", cv };
  await save(settings);
  const doc = await cvData();
  assert.equal(doc.summary, cv.summary);
  assert.equal(doc.contact.find(item => item.label === "Ngày sinh")?.value, "29/02/2000");
  assert.ok(doc.sections.some(section => section.title === "Học vấn"));
  const admin = await (await call("/admin/settings")).text();
  assert.ok(admin.includes("CV &amp; hồ sơ ứng tuyển"));
  const home = await (await call("/")).text();
  assert.ok(home.includes("Tải CV"));
  assert.ok(!home.includes("Cùng hợp tác"));
  const preview = await (await call("/cv", "GET", undefined, false)).text();
  assert.ok(preview.includes(cv.summary));
  const [regular, semibold] = await Promise.all([readFile("public/fonts/BeVietnamPro-Regular.ttf"), readFile("public/fonts/BeVietnamPro-SemiBold.ttf")]);
  await mkdir(".local/cv-qa", { recursive: true });
  await writeFile(".local/cv-qa/full.pdf", await createCvPdf(doc, { regular, semibold }));
  await save({ ...settings, cv: { ...cv, projectIds: ["duplicate", "duplicate"] } }, 400);
  const { cv: omitted, ...legacy } = settings;
  assert.ok(omitted);
  await save(legacy);
  assert.equal((await cvData()).summary, cv.summary);
  await save({ ...settings, cv: defaultCv() });
  assert.equal((await cvData()).summary, initial.bio);
  assert.ok(!(await cvData()).contact.some(item => item.label === "Ngày sinh"));
  console.log("PASS: public CV/download data, admin round trip, preview, Vietnamese PDF, legacy saves, invalid input and clearing.");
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
