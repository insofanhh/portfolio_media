import Link from "next/link";
import { ArrowUpRight, Camera, Clapperboard, Images, Layers, Play } from "lucide-react";
import type { PublicProject } from "@/lib/types";
import { formatDuration } from "@/lib/utils";
import { MediaImage } from "./media-image";
import styles from "./work-project-list.module.css";

const categories = {
  VIDEO: { label: "Video", Icon: Clapperboard },
  PHOTO: { label: "Nhiếp ảnh", Icon: Camera },
  MIXED: { label: "Ảnh & video", Icon: Layers },
};

export function WorkProjectList({ projects }: { projects: PublicProject[] }) {
  return <section className={`panel-section ${styles.panel}`} aria-label="Các dự án đã thực hiện">
    <div className={styles.columns} aria-hidden="true">
      <span>Tác phẩm</span><span>Dự án & vai trò</span><span>Khách hàng / năm</span><span />
    </div>
    <ul className={styles.list}>
      {projects.map((project, index) => {
        const { label, Icon } = categories[project.type];
        const videos = project.main.filter(media => media.kind === "video");
        const photoCount = project.main.filter(media => media.kind === "image").length;
        const video = videos[0];
        const duration = video?.duration && video.duration > 0 ? formatDuration(video.duration) : "";
        const orientation = video && video.width > 0 && video.height > 0
          ? video.width === video.height ? "Vuông" : video.width < video.height ? "Dọc" : "Ngang"
          : "";
        const count = project.type === "PHOTO" ? photoCount ? `${photoCount} ảnh` : ""
          : project.type === "VIDEO" ? videos.length > 1 ? `${videos.length} video` : duration || (videos.length ? "Video" : "")
          : [photoCount ? `${photoCount} ảnh` : "", videos.length ? `${videos.length} video` : ""].filter(Boolean).join(" · ");
        const portraitVideo = (project.type === "VIDEO" || project.cover.kind === "video") && project.cover.height > project.cover.width;
        const BadgeIcon = project.type === "PHOTO" ? Images : project.type === "VIDEO" ? Play : Layers;
        const titleId = `work-project-${project.id}`;

        return <li key={project.id} className={`work-project-row ${styles.row}`}>
          <article>
            <Link className={styles.link} href={`/work/${project.slug}`} aria-labelledby={titleId} prefetch={false}>
              <div className={`${styles.cover} ${portraitVideo ? styles.portrait : ""}`}>
                <MediaImage media={project.cover} fit={portraitVideo ? "contain" : "cover"} priority={index === 0} sizes="(max-width: 640px) 92px, (max-width: 960px) 140px, 172px" />
                {count && <span className={styles.mediaCount}><BadgeIcon size={12} aria-hidden="true" />{count}</span>}
              </div>
              <div className={styles.content}>
                <p className={styles.category}><Icon size={14} aria-hidden="true" />{label}{project.type === "VIDEO" && orientation && <span>· {orientation}</span>}</p>
                <h2 id={titleId} className={styles.title}>{project.title}</h2>
                {project.role.trim() && <p className={styles.role}><span>Vai trò:</span> {project.role}</p>}
              </div>
              {project.summary.trim() && <p className={styles.summary}>{project.summary}</p>}
              <dl className={styles.metadata}>
                {project.client.trim() && <div className={styles.clientEntry}><dt className={styles.clientLabel}>Khách hàng:</dt><dd className={styles.client}>{project.client}</dd></div>}
                {project.year > 0 && <div><dt className="sr-only">Năm</dt><dd>{project.year}</dd></div>}
                {!!project.tags.length && <div className={styles.tags}><dt className="sr-only">Chủ đề</dt><dd>{project.tags.slice(0, 2).join(" / ")}</dd></div>}
              </dl>
              <span className={styles.cta}>Xem dự án <ArrowUpRight size={16} aria-hidden="true" /></span>
            </Link>
          </article>
        </li>;
      })}
    </ul>
  </section>;
}
