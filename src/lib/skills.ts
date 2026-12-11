export const skillIcons = ["camera", "clapperboard", "scissors", "lightbulb", "palette", "aperture", "monitor", "pen-tool", "laptop", "smartphone", "mic", "headphones", "hard-drive"] as const;
export type SkillIconName = typeof skillIcons[number];
export interface Skill { id: string; icon: SkillIconName; title: string; description: string }
export const maxSkills = 12;
export const defaultSkills: Skill[] = [
  { id: "photography", icon: "camera", title: "Nhiếp ảnh", description: "Ánh sáng, bố cục & hình ảnh" },
  { id: "filmmaking", icon: "clapperboard", title: "Quay phim", description: "Khung hình & chuyển động" },
  { id: "editing", icon: "scissors", title: "Dựng video", description: "Nhịp dựng & kể chuyện" },
  { id: "concept", icon: "lightbulb", title: "Lên ý tưởng", description: "Nội dung & concept" },
];

// Older settings have no skills field. An intentionally empty array stays empty.
export function normalizeSkills(value: unknown, fallback: readonly Skill[] = defaultSkills): Skill[] {
  if (value === undefined) return fallback.map(skill => ({ ...skill }));
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap(item => {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(item.id) || seen.has(item.id) || typeof item.title !== "string" || !item.title.trim() || !skillIcons.includes(item.icon)) return [];
    seen.add(item.id);
    return [{ id: item.id, icon: item.icon as SkillIconName, title: item.title.trim().slice(0, 80), description: typeof item.description === "string" ? item.description.trim().slice(0, 240) : "" }];
  }).slice(0, maxSkills);
}
