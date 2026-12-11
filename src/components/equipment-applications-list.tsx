import type { Skill } from "@/lib/skills";
import { SkillItems } from "./skills-list";
import styles from "./skills-list.module.css";

export function EquipmentApplicationsList({ equipment, applications }: { equipment: Skill[]; applications: Skill[] }) {
  if (!equipment.length && !applications.length) return null;
  return <section className={styles.skills} aria-label="Thiết bị & Ứng dụng">
    <h2 className={styles.heading}>Thiết bị & Ứng dụng</h2>
    <div className={styles.groups}>
      {equipment.length > 0 && <div role="group" aria-label="Thiết bị"><p className={styles.groupHeading}>Thiết bị</p><SkillItems skills={equipment} /></div>}
      {applications.length > 0 && <div role="group" aria-label="Ứng dụng"><p className={styles.groupHeading}>Ứng dụng</p><SkillItems skills={applications} /></div>}
    </div>
  </section>;
}
