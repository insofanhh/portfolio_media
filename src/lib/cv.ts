import { z } from "zod";
import { formatDateOfBirth } from "./date-of-birth";
import type { PublicProject, Settings } from "./types";
import type { CvIconName } from "./cv-icons";

const entrySchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  title: z.string().trim().min(1).max(140),
  subtitle: z.string().trim().max(140),
  period: z.string().trim().max(80),
  description: z.string().trim().max(2000),
});
const entriesSchema = z.array(entrySchema).max(12).refine(entries => new Set(entries.map(entry => entry.id)).size === entries.length, "Danh sách bị trùng mã.");
export const cvSchema = z.object({
  headline: z.string().trim().max(100),
  summary: z.string().trim().max(1500),
  experience: entriesSchema,
  education: entriesSchema,
  certifications: entriesSchema,
  languages: z.string().trim().max(800),
  achievements: z.string().trim().max(2000),
  includeDateOfBirth: z.boolean(),
  includeProjects: z.boolean(),
  projectIds: z.array(z.string().min(1).max(64)).max(4).refine(ids => new Set(ids).size === ids.length, "Dự án bị trùng."),
});
export type CvSettings = z.infer<typeof cvSchema>;
export type CvEntry = z.infer<typeof entrySchema>;
export function defaultCv(): CvSettings {
  return { headline: "", summary: "", experience: [], education: [], certifications: [], languages: "", achievements: "", includeDateOfBirth: false, includeProjects: true, projectIds: [] };
}
export function normalizeCv(value: unknown): CvSettings {
  const parsed = cvSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultCv();
}
export type CvProject = Pick<PublicProject, "id" | "slug" | "title" | "summary" | "role" | "client" | "year" | "isDemo">;
export interface CvDocument {
  name: string;
  brand: string;
  headline: string;
  summary: string;
  portfolioUrl: string;
  portrait?: { url: string; alt: string; focalX: number; focalY: number } | null;
  contact: { label: string; value: string; href?: string }[];
  sections: { title: string; compact?: boolean; entries: { title: string; meta?: string; description: string; href?: string; icon?: CvIconName }[] }[];
}
export function cvSectionKind(section: CvDocument["sections"][number]) {
  return ({ "Học vấn": "education", "Chứng chỉ & đào tạo": "certifications", "Kinh nghiệm làm việc": "experience", "Dự án tiêu biểu": "projects", "Kỹ năng chuyên môn": "skills", "Thiết bị & ứng dụng": "tools" } as Record<string, string>)[section.title] || "other";
}
export function buildCvDocument(settings: Settings, projects: CvProject[], origin: string): CvDocument {
  const cv = normalizeCv(settings.cv);
  const portfolioUrl = new URL("/work", origin).href;
  const contact = [
    { label: "Khu vực", value: settings.location },
    { label: "Email", value: settings.email, href: `mailto:${settings.email}` },
    { label: "Điện thoại", value: settings.phone, href: `tel:${settings.phone.replace(/[^+\d]/g, "")}` },
    ...(cv.includeDateOfBirth ? [{ label: "Ngày sinh", value: formatDateOfBirth(settings.dateOfBirth) }] : []),
  ].filter(item => item.value.trim());
  const sections: CvDocument["sections"] = [];
  function entries(title: string, items: CvEntry[]) {
    if (items.length) sections.push({ title, entries: items.map(item => ({ title: item.title, meta: [item.subtitle, item.period].filter(Boolean).join(" · "), description: item.description })) });
  }
  entries("Học vấn", cv.education);
  entries("Chứng chỉ & đào tạo", cv.certifications);
  entries("Kinh nghiệm làm việc", cv.experience);
  const eligible = projects.filter(project => !project.isDemo);
  const selected = cv.projectIds.length ? cv.projectIds.flatMap(id => eligible.find(project => project.id === id) || []) : eligible.slice(0, 3);
  if (cv.includeProjects && selected.length) sections.push({ title: "Dự án tiêu biểu", entries: selected.map(project => ({ title: project.title, meta: [project.role, project.client, String(project.year)].filter(Boolean).join(" · "), description: project.summary, href: new URL(`/work/${project.slug}`, origin).href })) });
  if (settings.skills.length) sections.push({ title: "Kỹ năng chuyên môn", compact: true, entries: settings.skills.map(skill => ({ title: skill.title, description: skill.description, icon: "check" })) });
  const tools = [
    ...settings.applications.flatMap(item => item.title.split(/[,;\n]/).map(title => ({ title: title.trim(), description: item.description, icon: "monitor" as const }))),
    ...settings.equipment.flatMap(item => item.title.split(/[,;\n]/).map(title => ({ title: title.trim(), description: item.description, icon: "camera" as const }))),
  ].filter(item => item.title);
  if (tools.length) sections.push({ title: "Thiết bị & ứng dụng", compact: true, entries: tools });
  if (cv.languages) sections.push({ title: "Ngoại ngữ", entries: [{ title: "", description: cv.languages }] });
  if (cv.achievements) sections.push({ title: "Thành tích & ghi nhận", entries: [{ title: "", description: cv.achievements }] });
  const portraitVariants = settings.profileImage?.variants.filter(item => ["IMAGE", "THUMBNAIL"].includes(item.kind) && item.width).sort((a, b) => a.width! - b.width!) || [];
  const portraitVariant = portraitVariants.find(item => item.width! >= 480) || portraitVariants.at(-1);
  const portrait = portraitVariant && settings.profileImage ? { url: portraitVariant.url, alt: settings.profileImage.alt || `Chân dung ${settings.name}`, focalX: settings.profileImage.focalX, focalY: settings.profileImage.focalY } : null;
  return { name: settings.name, brand: settings.brand, headline: cv.headline || settings.profession, summary: cv.summary || settings.bio, portfolioUrl, portrait, contact, sections };
}
export function cvFilename(name: string): string {
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return `${slug || "portfolio"}-cv.pdf`;
}
