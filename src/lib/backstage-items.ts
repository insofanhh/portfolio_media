import type { BackstageItem, PublicProject } from "./types";

export function mergeBackstageItems(projects: PublicProject[], standalone: BackstageItem[]): BackstageItem[] {
  const items = new Map<string, BackstageItem>();
  for (const item of standalone) items.set(item.media.id, { ...item, projects: [...item.projects] });
  for (const project of projects) for (const media of project.backstage) {
    const existing = items.get(media.id);
    const link = { title: project.title, slug: project.slug };
    if (existing) {
      if (!existing.projects.some(item => item.slug === link.slug)) existing.projects.push(link);
    } else items.set(media.id, { media, title: media.caption || "Hậu trường", source: "project", projects: [link] });
  }
  return [...items.values()];
}
