"use client";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Film, ImageIcon, X } from "lucide-react";
import type { PublicMedia } from "@/lib/types";
import { MediaImage } from "./media-image";
import { VideoPlayer } from "./video-player";
import styles from "./media-modal.module.css";

export function MediaModal({ items, index, onChange, onClose, projectTitle = "Nhật ký hậu trường", title, projectLinks = [] }: {
  items: PublicMedia[]; index: number | null; onChange: (index: number) => void; onClose: () => void;
  projectTitle?: string; title?: string; projectLinks?: { title: string; href: string }[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const headingId = useId();
  const item = index !== null ? items[index] : null;
  const open = !!item;
  useEffect(() => {
    if (!open) return;
    document.querySelectorAll("video").forEach(video => { if (!ref.current?.contains(video)) video.pause(); });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [open]);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) { returnFocus.current = document.activeElement as HTMLElement; dialog.showModal(); }
    else if (!open && dialog.open) dialog.close();
  }, [open]);
  function move(delta: number) { if (index !== null && items.length) onChange((index + delta + items.length) % items.length); }
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={headingId}
    onClose={() => { onClose(); returnFocus.current?.focus({ preventScroll: true }); }} onCancel={onClose}
    onKeyDown={event => {
      if ((event.target as HTMLElement).closest(".video-player,input,select,textarea")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); move(event.key === "ArrowLeft" ? -1 : 1); }
    }} onClick={event => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}>
    <header className={styles.header}><div><p className="eyebrow">BEHIND THE SCENES <span>/ {item?.kind === "video" ? "VIDEO" : "PHOTO"}</span></p><h2 id={headingId}>{title || item?.caption || "Một góc hậu trường"}</h2></div><button className={styles.control} onClick={onClose} aria-label="Đóng trình xem"><X size={21} /></button></header>
    <div className={styles.stage}>
      {item && <><MediaImage media={item} className={styles.blur} thumbnail /><div className={styles.media}>{item.kind === "video" ? <VideoPlayer key={item.id} media={item} autoPlay /> : <MediaImage key={item.id} media={item} fit="contain" priority sizes="(max-width: 700px) 95vw, 1000px" />}</div></>}
      {items.length > 1 && <><button className={`${styles.control} ${styles.prev}`} onClick={() => move(-1)} aria-label="Media trước"><ChevronLeft size={22} /></button><button className={`${styles.control} ${styles.next}`} onClick={() => move(1)} aria-label="Media tiếp theo"><ChevronRight size={22} /></button></>}
    </div>
    <footer className={styles.footer}><div className={styles.details}><p className={styles.source}>{item?.kind === "video" ? <Film size={15} /> : <ImageIcon size={15} />}{projectTitle}</p>{item?.caption && title && item.caption !== title && <p className={styles.caption}>{item.caption}</p>}
      {projectLinks.length > 0 && <div className={styles.links}>{projectLinks.map(project => <Link className="button button-dark" key={project.href} href={project.href} onClick={onClose}>Xem dự án{projectLinks.length > 1 ? `: ${project.title}` : ""}<ArrowUpRight size={15} /></Link>)}</div>}
    </div><span className={styles.counter} aria-live="polite">{index !== null ? String(index + 1).padStart(2, "0") : "00"}<span> / {String(items.length).padStart(2, "0")}</span></span></footer>
  </dialog>;
}
