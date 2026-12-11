import { Aperture, Camera, Clapperboard, HardDrive, Headphones, Laptop, Lightbulb, Mic, Monitor, Palette, PenTool, Scissors, Smartphone } from "lucide-react";
import type { SkillIconName } from "@/lib/skills";

const icons = { camera: Camera, clapperboard: Clapperboard, scissors: Scissors, lightbulb: Lightbulb, palette: Palette, aperture: Aperture, monitor: Monitor, "pen-tool": PenTool, laptop: Laptop, smartphone: Smartphone, mic: Mic, headphones: Headphones, "hard-drive": HardDrive };
export const skillIconLabels: Record<SkillIconName, string> = {
  camera: "Máy ảnh", clapperboard: "Quay phim", scissors: "Dựng phim", lightbulb: "Ý tưởng",
  palette: "Màu sắc", aperture: "Ống kính", monitor: "Màn hình", "pen-tool": "Thiết kế",
  laptop: "Máy tính", smartphone: "Điện thoại", mic: "Micro", headphones: "Tai nghe", "hard-drive": "Ổ lưu trữ",
};
export function SkillIcon({ name, size = 22 }: { name: SkillIconName; size?: number }) {
  const Icon = icons[name];
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" focusable="false" />;
}
