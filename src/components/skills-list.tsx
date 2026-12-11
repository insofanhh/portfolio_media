import type { Skill } from "@/lib/skills";
import { ArrowUpRight } from "lucide-react";
import { SkillIcon } from "./skill-icon";
import styles from "./skills-list.module.css";

export function SkillsList({ skills, layout = "grid" }: { skills: Skill[]; layout?: "grid" | "rows" }) {
  if (!skills.length) return null;
  if (layout === "rows") return <section className={styles.compact} aria-label="Kỹ năng">
    <ul className={styles.rows}>
      {skills.map(skill => <li key={skill.id}><span>{skill.title}</span><ArrowUpRight size={15} aria-hidden="true" focusable="false" /></li>)}
    </ul>
  </section>;
  return <section className={styles.skills} aria-label="Kỹ năng">
    <h2 className={styles.heading}>Kỹ năng</h2>
    <SkillItems skills={skills} />
  </section>;
}

export function SkillItems({ skills }: { skills: Skill[] }) {
  return <ul className={styles.list}>
      {skills.map(skill => <li key={skill.id}>
        <span className={styles.icon}><SkillIcon name={skill.icon} /></span>
        <h3>{skill.title}</h3>
        {skill.description && <p>{skill.description}</p>}
      </li>)}
    </ul>;
}
