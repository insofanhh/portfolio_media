import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { publishedProjects, siteSettings } from "@/lib/projects";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WorkProjectList } from "@/components/work-project-list";
import styles from "./work-page.module.css";

export const metadata: Metadata = { title: "Dự án", description: "Khám phá các bộ ảnh và phim sản phẩm, cùng câu chuyện và vai trò trong từng dự án.", alternates: { canonical: "/work" } };
export default async function WorkPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const [projects, settings, query] = await Promise.all([publishedProjects(), siteSettings(), searchParams]);
  const filters = [["ALL", "Tất cả"], ["VIDEO", "Video"], ["PHOTO", "Nhiếp ảnh"], ["MIXED", "Ảnh & video"]].map(([value, label]) => ({
    value, label, count: value === "ALL" ? projects.length : projects.filter(project => project.type === value).length,
  })).filter(filter => filter.count > 0);
  const type = filters.some(filter => filter.value === query.type) ? query.type! : "ALL";
  const filtered = projects.filter(project => type === "ALL" || project.type === type);
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(pages, requestedPage)) : 1;
  const selected = filtered.slice((page - 1) * 12, page * 12);
  const url = (next: number) => `/work?${type !== "ALL" ? `type=${type}&` : ""}page=${next}`;
  return <div className="site-shell">
    <SiteHeader brand={settings.brand} />
    <main id="main-content" className={`work-page ${styles.workPage}`}>
      <header className={`page-heading ${styles.heading}`}>
        <p className="eyebrow">SELECTED WORK / PHOTO & MOTION</p>
        <h1>Những dự án.<br />Những dấu ấn<span>.</span></h1>
        <p>Một góc nhìn về các tác phẩm và vai trò tôi đảm nhận trong từng dự án.</p>
      </header>
      <div className={styles.toolbar}>
        {filters.length > 0 && <nav className={`project-filters ${styles.filters}`} aria-label="Lọc dự án">
          {filters.map(({ value, label, count }) => <Link key={value} href={value === "ALL" ? "/work" : `/work?type=${value}`} className={type === value ? "is-active" : ""} aria-current={type === value ? "page" : undefined} scroll={false} prefetch={false}>{label}<span>{count}</span></Link>)}
        </nav>}
        <p className={styles.result} role="status">{filtered.length ? `Hiển thị ${(page - 1) * 12 + 1}–${Math.min(page * 12, filtered.length)} / ${filtered.length} dự án` : "Chưa có dự án được xuất bản"}</p>
      </div>
      {selected.length ? <WorkProjectList projects={selected} /> : <div className="empty-state"><h2>Những câu chuyện mới đang được chuẩn bị.</h2><p>Hãy quay lại sau hoặc chia sẻ ý tưởng của bạn với tôi.</p><Link href="/contact" className="button button-dark">Cùng hợp tác ↗</Link></div>}
      {pages > 1 && <nav className={`pagination ${styles.pagination}`} aria-label="Phân trang">
        {page > 1 && <Link href={url(page - 1)} prefetch={false}><ArrowLeft size={16} /> Trang trước</Link>}
        <span>Trang {page} / {pages}</span>
        {page < pages && <Link href={url(page + 1)} prefetch={false}>Trang sau <ArrowRight size={16} /></Link>}
      </nav>}
    </main>
    <SiteFooter settings={settings} />
  </div>;
}
