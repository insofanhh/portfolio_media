"use client";
import type { Skill } from "@/lib/skills";
import { SkillsEditor } from "./skills-editor";
import styles from "./skills-editor.module.css";

export function EquipmentApplicationsEditor({ equipment, applications, onEquipmentChange, onApplicationsChange }: {
  equipment: Skill[]; applications: Skill[];
  onEquipmentChange: (items: Skill[]) => void; onApplicationsChange: (items: Skill[]) => void;
}) {
  return <section className={styles.tools} aria-label="Thiết bị & Ứng dụng">
    <h3>Thiết bị & Ứng dụng</h3>
    <p className="help-text">Những công cụ bạn biết sử dụng. Hiển thị dưới Kỹ năng trên trang chủ và trang Giới thiệu sau khi lưu.</p>
    <SkillsEditor kind="equipment" value={equipment} onChange={onEquipmentChange} />
    <SkillsEditor kind="applications" value={applications} onChange={onApplicationsChange} />
  </section>;
}
