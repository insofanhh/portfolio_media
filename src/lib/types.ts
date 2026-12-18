import { defaultSkills, type Skill } from "./skills";
import { defaultCv, type CvSettings } from "./cv";

export type ProjectType = "PHOTO" | "VIDEO" | "MIXED";
export type Placement = "MAIN" | "BEHIND_THE_SCENES";

export interface PublicVariant {
  id: string;
  kind: string;
  name: string;
  url: string;
  width: number | null;
  height: number | null;
  bytes: number;
  mime: string;
}
export interface PublicMedia {
  id: string;
  kind: "image" | "video";
  name: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
  duration: number | null;
  focalX: number;
  focalY: number;
  variants: PublicVariant[];
}
export interface PublicProject {
  id: string;
  slug: string;
  title: string;
  type: ProjectType;
  summary: string;
  concept: string;
  scope: string;
  role: string;
  client: string;
  year: number;
  credits: string;
  tags: string[];
  featuredOrder: number;
  isDemo: boolean;
  seoTitle: string;
  seoDescription: string;
  publishedAt: string;
  cover: PublicMedia;
  main: PublicMedia[];
  backstage: PublicMedia[];
}
export interface BackstageItem {
  media: PublicMedia;
  title: string;
  projects: { title: string; slug: string }[];
  source: "project" | "standalone";
}
export interface Settings {
  cv: CvSettings;
  name: string;
  brand: string;
  profession: string;
  dateOfBirth: string;
  bio: string;
  about: string;
  skills: Skill[];
  equipment: Skill[];
  applications: Skill[];
  email: string;
  phone: string;
  location: string;
  instagram: string;
  tiktok: string;
  youtube: string;
  heroProjectId: string;
  profileMediaId: string;
  profileImageAlt: string;
  profileImage: PublicMedia | null;
}
export const defaultSettings: Settings = {
  cv: defaultCv(),
  name: "Tên của bạn",
  brand: "Anhhv",
  profession: "Photo & Videographer",
  dateOfBirth: "",
  bio: "Tôi tạo nên những hình ảnh và thước phim giàu cảm xúc, giúp thương hiệu kể câu chuyện của riêng mình.",
  about: "Tôi đồng hành từ concept, sản xuất đến hậu kỳ, với sự chỉn chu trong từng chi tiết và một góc nhìn nhất quán cho thương hiệu.",
  email: "",
  skills: defaultSkills,
  equipment: [],
  applications: [],
  phone: "",
  location: "Việt Nam",
  instagram: "",
  tiktok: "",
  youtube: "",
  heroProjectId: "",
  profileMediaId: "",
  profileImageAlt: "",
  profileImage: null,
};
