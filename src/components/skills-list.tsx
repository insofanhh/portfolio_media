import type { Skill } from "@/lib/skills";
import { SkillIcon } from "./skill-icon";
import styles from "./skills-list.module.css";

export function SkillsList({ skills }: { skills: Skill[] }) {
  if (!skills.length) return null;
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
