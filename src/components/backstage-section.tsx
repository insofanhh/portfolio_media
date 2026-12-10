"use client";
import { useState } from "react";
import { ArrowUpRight, Play } from "lucide-react";
import type { PublicMedia } from "@/lib/types";
import { selectBackstagePreview } from "@/lib/backstage-preview";
import { MediaImage } from "./media-image";
import { MediaModal } from "./media-modal";
import styles from "./backstage-section.module.css";

export function BackstageSection({ items }: { items: { media: PublicMedia; project: string }[] }) {
  const [index, setIndex] = useState<number | null>(null);
  if (!items.length) return null;
  const { mainIndex, secondaryIndexes } = selectBackstagePreview(items);
  const main = items[mainIndex].media;

  return <section className="content-section backstage-section" id="behind-the-scenes">
    <div className="section-heading"><div><p className="eyebrow">BEHIND THE SCENES</p><h2>Đằng sau một khung hình<span>.</span></h2></div><p className="section-note">Những điều diễn ra trước khi bấm máy</p></div>
    <div className={`backstage-home-grid ${secondaryIndexes.length ? "" : styles.withoutSideItems}`}>
      <button className="backstage-feature" onClick={() => setIndex(mainIndex)} aria-label="Xem hậu trường trên trường quay">
        <MediaImage media={main} />
        <span className="project-type-label">{main.kind === "video" ? "BTS VIDEO" : "BTS PHOTO"}</span>
        {main.kind === "video" && <span className="card-play"><Play size={17} aria-hidden="true" /></span>}
        <span className="backstage-feature-title">On set.<small>Ánh sáng, máy quay & một ý tưởng</small></span>
      </button>
      {!!secondaryIndexes.length && <div className={`backstage-stills ${secondaryIndexes.length === 1 ? styles.oneSideItem : ""}`}>
        {secondaryIndexes.map(itemIndex => {
          const media = items[itemIndex].media;
          const video = media.kind === "video";
          return <button key={media.id} onClick={() => setIndex(itemIndex)} aria-label={`Xem ${video ? "video" : "ảnh"} hậu trường: ${media.caption || media.alt || items[itemIndex].project}`}>
            <MediaImage media={media} sizes="(max-width: 800px) 45vw, (max-width: 1328px) 32vw, 410px" />
            {video && <Play className={styles.videoMark} size={20} aria-hidden="true" />}
            <span>{media.caption || (video ? "Video hậu trường" : "Hậu trường")}<ArrowUpRight size={13} aria-hidden="true" /></span>
          </button>;
        })}
      </div>}
      <div className="backstage-copy">
        <p className="eyebrow">THE MAKING OF</p>
        <h3>Tác phẩm đẹp<br />{" "}bắt đầu từ<br />{" "}một quá trình.</h3>
        <p>Một góc nhìn gần hơn về cách tôi xây dựng ánh sáng, sắp đặt bối cảnh và làm việc cùng đội ngũ.</p>
        <button className="button button-light" onClick={() => setIndex(mainIndex)}>Khám phá hậu trường <ArrowUpRight size={15} /></button>
      </div>
    </div>
    <MediaModal items={items.map(item => item.media)} index={index} onChange={setIndex} onClose={() => setIndex(null)} projectTitle={index !== null ? items[index].project : "Hậu trường"} />
  </section>;
}
