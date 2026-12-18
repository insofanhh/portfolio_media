import type { CvDocument as Document } from "@/lib/cv";
import styles from "./cv-document.module.css";

export function CvDocument({ data }: { data: Document }) {
  return <article className={styles.document} aria-label={`CV ${data.name}`}>
    <header className={styles.header}><p className={styles.eyebrow}>{data.brand} / CREATIVE MEDIA</p><h1>{data.name}</h1><p className={styles.headline}>{data.headline}</p>
      <dl className={styles.contact}>{data.contact.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.href ? <a href={item.href}>{item.value}</a> : item.value}</dd></div>)}<div><dt>Portfolio</dt><dd><a href={data.portfolioUrl}>{data.portfolioUrl.replace(/^https?:\/\//, "")}</a></dd></div></dl>
      {data.summary && <p className={styles.summary}>{data.summary}</p>}
    </header>
    {data.sections.map(section => <section key={section.title} className={`${styles.section} ${section.compact ? styles.compact : ""}`}><h2>{section.title}</h2>{section.entries.map((entry, index) => <div key={`${entry.title}-${index}`} className={styles.entry}>
      {entry.title && <h3>{entry.title}</h3>}{entry.meta && <p className={styles.meta}>{entry.meta}</p>}{entry.description && <p>{entry.description}</p>}{entry.href && <a className={styles.projectLink} href={entry.href}>Xem dự án trên portfolio ↗</a>}
    </div>)}</section>)}
    <footer className={styles.footer}>PHOTO / VIDEO / VISUAL STORYTELLING</footer>
  </article>;
}
