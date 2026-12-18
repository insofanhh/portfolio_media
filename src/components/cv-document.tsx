/* eslint-disable @next/next/no-img-element -- Uses the existing optimized public profile thumbnail. */
import { cvSectionKind, type CvDocument as Document } from "@/lib/cv";
import { contactIcon, cvIconPaths, type CvIconName } from "@/lib/cv-icons";
import styles from "./cv-document.module.css";

function Icon({ name, size = 16 }: { name: CvIconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={cvIconPaths[name]} /></svg>;
}
function Section({ section }: { section: Document["sections"][number] }) {
  const kind = cvSectionKind(section);
  const chips = kind === "skills" || kind === "tools";
  return <section className={`${styles.section} ${kind === "experience" ? styles.timeline : ""} ${chips ? styles.chips : ""}`}>
    <h2>{section.title}</h2><div className={styles.entries}>{section.entries.map((entry, index) => <div key={`${entry.title}-${index}`} className={styles.entry}>
      {chips && <span className={styles.chipIcon}><Icon name={entry.icon || "check"} /></span>}
      <div className={styles.entryBody}>{entry.title && <h3>{entry.title}</h3>}{entry.meta && <p className={styles.meta}>{entry.meta}</p>}
        {entry.description && (kind === "experience" ? <ul>{entry.description.split("\n").filter(line => line.trim()).map((line, i) => <li key={i}>{line.replace(/^\s*[-•]\s*/, "")}</li>)}</ul> : <p>{entry.description}</p>)}
        {entry.href && <a className={styles.projectLink} href={entry.href}>Xem dự án trên portfolio <span aria-hidden="true">↗</span></a>}
      </div>
    </div>)}</div>
  </section>;
}
export function CvDocument({ data }: { data: Document }) {
  const credentials = data.sections.filter(section => ["education", "certifications"].includes(cvSectionKind(section)));
  const sections = data.sections.filter(section => !credentials.includes(section));
  const contacts = [...data.contact, { label: "Portfolio", value: data.portfolioUrl.replace(/^https?:\/\//, ""), href: data.portfolioUrl }];
  return <article className={styles.document} aria-label={`CV ${data.name}`}>
    <header className={styles.header}>
      <div className={styles.portrait}>{data.portrait ? <img src={data.portrait.url} alt={data.portrait.alt} width={240} height={240} style={{ objectPosition: `${data.portrait.focalX * 100}% ${data.portrait.focalY * 100}%` }} /> : <span aria-label={`Ảnh đại diện ${data.name}`}>{data.name.trim().split(/\s+/).map(word => word[0]).slice(-2).join("")}</span>}</div>
      <div className={styles.introduction}><p className={styles.eyebrow}>{data.brand} / CREATIVE MEDIA</p><h1>{data.name}</h1><p className={styles.headline}>{data.headline}</p>{data.summary && <p className={styles.summary}>{data.summary}</p>}
        <dl className={styles.contact}>{contacts.map(item => <div key={item.label}><dt title={item.label}><Icon name={contactIcon(item.label)} size={14} /><span className="sr-only">{item.label}</span></dt><dd>{item.href ? <a href={item.href}>{item.value}</a> : item.value}</dd></div>)}</dl>
      </div>
    </header>
    {!!credentials.length && <div className={styles.credentials}>{credentials.map(section => <Section key={section.title} section={section} />)}</div>}
    {sections.map(section => <Section key={section.title} section={section} />)}
    <footer className={styles.footer}>PHOTO / VIDEO / VISUAL STORYTELLING</footer>
  </article>;
}
