import type { Metadata } from "next";
import { backstageItems } from "@/lib/backstage";
import { siteSettings } from "@/lib/projects";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BackstageGallery } from "@/components/backstage-gallery";

export const metadata: Metadata = { title: "Hậu trường", description: "Những khoảnh khắc phía sau khung hình: bối cảnh, ánh sáng và quá trình thực hiện các tác phẩm của Anh Hà.", alternates: { canonical: "/backstage" } };
export default async function BackstagePage() {
  const [settings, items] = await Promise.all([siteSettings(), backstageItems()]);
  return <div className="site-shell"><SiteHeader brand={settings.brand} /><main id="main-content" className="work-page"><header className="page-heading"><p className="eyebrow">BEHIND THE SCENES / VISUAL DIARY</p><h1>Phía sau khung hình.</h1><p>Những khoảnh khắc từ trường quay, những buổi chụp và hành trình biến một ý tưởng thành tác phẩm.</p></header><BackstageGallery items={items} /></main><SiteFooter settings={settings} /></div>;
}
