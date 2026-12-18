import { db } from "@/lib/db";
import { defaultSettings, type Settings } from "@/lib/types";
import { SettingsForm } from "@/components/admin/settings-form";
import { requireUser } from "@/lib/auth";
import { normalizeCv } from "@/lib/cv";
import { publishedProjects } from "@/lib/projects";
import { normalizeSkills } from "@/lib/skills";
export default async function SettingsPage() {
  await requireUser();
  const [settings, projects] = await Promise.all([db.siteSettings.findUnique({ where: { id: "site" } }), publishedProjects()]);
  const data = settings?.data as Partial<Settings> | undefined;
  return <><div className="admin-page-heading"><div><p className="eyebrow">MAKE THE SPACE YOURS</p><h1>Cài đặt website</h1><p>Tên, giới thiệu và những cách khách hàng có thể tìm đến bạn.</p></div></div><SettingsForm initial={{ ...defaultSettings, ...data, cv: normalizeCv(data?.cv), skills: normalizeSkills(data?.skills), equipment: normalizeSkills(data?.equipment, []), applications: normalizeSkills(data?.applications, []) }} projects={projects.map(({ id, slug, title, summary, role, client, year, isDemo }) => ({ id, slug, title, summary, role, client, year, isDemo }))} /></>;
}
