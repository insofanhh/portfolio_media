import test from "node:test";
import assert from "node:assert/strict";
import { buildCvDocument, cvFilename, cvSchema, cvSectionKind, defaultCv, normalizeCv, type CvProject } from "../src/lib/cv";
import { defaultSettings } from "../src/lib/types";
import { settingsSchema } from "../src/lib/validation";

const project = (id: string, demo = false): CvProject => ({ id, slug: id, title: id, role: "Quay & dựng", client: "Khách hàng", year: 2026, summary: "Mô tả sản phẩm", isDemo: demo });
test("CV defaults reuse actual profile and exclude sample projects, empty credentials and private birthday", () => {
  const doc = buildCvDocument({ ...defaultSettings, name: "Anh Hà", dateOfBirth: "2002-01-09" }, [project("demo", true), project("one")], "https://portfolio.example");
  assert.equal(doc.name, "Anh Hà");
  assert.equal(doc.summary, defaultSettings.bio);
  assert.equal(doc.headline, defaultSettings.profession);
  assert.ok(!doc.contact.some(item => item.label === "Ngày sinh"));
  assert.ok(!doc.sections.some(section => ["Kinh nghiệm làm việc", "Học vấn", "Chứng chỉ & đào tạo", "Ngoại ngữ"].includes(section.title)));
  assert.deepEqual(doc.sections.find(section => section.title === "Dự án tiêu biểu")?.entries.map(entry => entry.title), ["one"]);
});
test("CV uses explicit project order, never leaks draft selection or falls back to unrelated projects", () => {
  const settings = { ...defaultSettings, cv: { ...defaultCv(), projectIds: ["two", "missing", "one"], includeDateOfBirth: true }, dateOfBirth: "2002-01-09" };
  const doc = buildCvDocument(settings, [project("one"), project("two")], "https://portfolio.example");
  assert.deepEqual(doc.sections.find(section => section.title === "Dự án tiêu biểu")?.entries.map(entry => entry.title), ["two", "one"]);
  assert.equal(doc.contact.find(item => item.label === "Ngày sinh")?.value, "09/01/2002");
  settings.cv.includeProjects = false;
  assert.ok(!buildCvDocument(settings, [project("one")], "https://portfolio.example").sections.some(section => section.title === "Dự án tiêu biểu"));
});
test("CV accepts legacy omission, preserves intentional empty groups and validates limits", () => {
  const { cv, ...legacy } = defaultSettings;
  assert.equal(settingsSchema.parse(legacy).cv, undefined);
  assert.deepEqual(normalizeCv(undefined), defaultCv());
  assert.deepEqual(normalizeCv(cv), cv);
  assert.notEqual(defaultCv().experience, defaultCv().experience);
  const entry = { id: "one", title: "Vai trò", subtitle: "Đơn vị", period: "2024 - 2026", description: "Kết quả" };
  assert.equal(cvSchema.safeParse({ ...cv, experience: [entry] }).success, true);
  for (const invalid of [{ ...cv, experience: [entry, entry] }, { ...cv, experience: [{ ...entry, title: " " }] }, { ...cv, summary: "a".repeat(1501) }, { ...cv, projectIds: ["one", "one"] }, { ...cv, projectIds: ["1", "2", "3", "4", "5"] }]) assert.equal(cvSchema.safeParse(invalid).success, false);
});
test("CV filenames normalize Vietnamese and cannot inject paths", () => {
  assert.equal(cvFilename("Anh Hà"), "anh-ha-cv.pdf");
  assert.equal(cvFilename("Đặng Ánh"), "dang-anh-cv.pdf");
  assert.equal(cvFilename("../../"), "portfolio-cv.pdf");
});

test("CV selects an optimized portrait, puts credentials first and separates each tool chip", () => {
  const cv = { ...defaultCv(), education: [{ id: "edu", title: "Truyền thông", subtitle: "Trường", period: "2020 - 2024", description: "" }], certifications: [{ id: "cert", title: "Quay phim", subtitle: "Đào tạo", period: "2024", description: "" }] };
  const profile = { id: "portrait", kind: "image" as const, name: "portrait", alt: "Ảnh profile", caption: "", width: 1080, height: 1350, duration: null, focalX: .4, focalY: .2, variants: [240, 480, 960].map(width => ({ id: String(width), kind: "IMAGE", name: String(width), url: `/profile-${width}.webp`, width, height: width, bytes: 1000, mime: "image/webp" })) };
  const doc = buildCvDocument({ ...defaultSettings, cv, profileImage: profile, applications: [{ id: "apps", icon: "monitor", title: "Capcut, Photoshop", description: "Hậu kỳ" }] }, [], "https://portfolio.example");
  assert.equal(doc.portrait?.url, "/profile-480.webp");
  assert.equal(doc.portrait?.focalY, .2);
  assert.deepEqual(doc.sections.slice(0, 2).map(cvSectionKind), ["education", "certifications"]);
  assert.deepEqual(doc.sections.find(section => cvSectionKind(section) === "tools")?.entries.map(entry => entry.title), ["Capcut", "Photoshop"]);
});
