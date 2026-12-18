import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CvDocument } from "@/components/cv-document";
import { CvDownloadButton } from "@/components/cv-download-button";
import { publishedProjects, siteSettings } from "@/lib/projects";
import { buildCvDocument } from "@/lib/cv";
import { appUrl } from "@/lib/env";

export const metadata: Metadata = { title: "CV", description: "Hồ sơ chuyên môn và các dự án nhiếp ảnh, video tiêu biểu.", alternates: { canonical: "/cv" } };
export default async function CvPage() {
  const [settings, projects] = await Promise.all([siteSettings(), publishedProjects()]);
  const data = buildCvDocument(settings, projects, appUrl());
  return <main id="main-content" className="cv-page"><div className="cv-toolbar"><Link href="/about" className="text-link"><ArrowLeft size={16} />Về trang Giới thiệu</Link><CvDownloadButton document={data} label="Tải CV PDF" /></div><CvDocument data={data} /></main>;
}
