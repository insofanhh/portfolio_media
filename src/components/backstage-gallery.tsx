"use client";
import { useState } from "react";
import { ArrowUpRight, Camera, Film, Play } from "lucide-react";
import type { BackstageItem } from "@/lib/types";
import { MediaImage } from "./media-image";
import { MediaModal } from "./media-modal";
import styles from "./backstage-gallery.module.css";

export function BackstageGallery({ items }: { items: BackstageItem[] }) {
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filtered = items.filter(item => filter === "all" || item.media.kind === filter);
  const index = filtered.findIndex(item => item.media.id === selectedId);
  const selected = filtered[index];
  return <>
    <div className={styles.toolbar}><div className={styles.filters} role="group" aria-label="Lọc hậu trường">{[["all", "Tất cả"], ["image", "Ảnh"], ["video", "Video"]].map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setSelectedId(null); }}>{label}<span>{items.filter(item => value === "all" || item.media.kind === value).length}</span></button>)}</div><p>{filtered.length} khoảnh khắc</p></div>
    {filtered.length ? <div className={styles.masonry}>{filtered.map(item => <article key={item.media.id} className={styles.card}><button onClick={() => setSelectedId(item.media.id)} aria-label={`Xem ${item.media.kind === "video" ? "video" : "ảnh"} hậu trường: ${item.title}`}>
      <MediaImage media={item.media} sizes="(max-width: 620px) 90vw, (max-width: 1000px) 45vw, 400px" />
      <span className={styles.kind}>{item.media.kind === "video" ? <Film size={12} /> : <Camera size={12} />}{item.media.kind === "video" ? "VIDEO" : "ẢNH"}</span>
      {item.media.kind === "video" && <span className={styles.play}><Play size={22} fill="currentColor" /></span>}
      <span className={styles.caption}><span><strong>{item.title}</strong><small>{item.projects.length ? `${item.projects[0].title}${item.projects.length > 1 ? ` + ${item.projects.length - 1} dự án` : ""}` : "Nhật ký hậu trường"}</small></span><ArrowUpRight size={18} /></span>
    </button></article>)}</div> : <div className={styles.empty}><Camera size={36} strokeWidth={1} /><p>Chưa có {filter === "video" ? "video" : filter === "image" ? "ảnh" : "media"} hậu trường. Những khoảnh khắc mới sẽ được cập nhật tại đây.</p></div>}
    <MediaModal items={filtered.map(item => item.media)} index={index >= 0 ? index : null} onChange={next => setSelectedId(filtered[next].media.id)} onClose={() => setSelectedId(null)} title={selected?.title} projectTitle={selected?.projects.length ? selected.projects.map(project => project.title).join(" · ") : "Hậu trường độc lập"} projectLinks={selected?.projects.map(project => ({ title: project.title, href: `/work/${project.slug}` }))} />
  </>;
}
