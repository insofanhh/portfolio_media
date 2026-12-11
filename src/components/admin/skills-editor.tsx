"use client";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { maxSkills, skillIcons, type Skill, type SkillIconName } from "@/lib/skills";
import { SkillIcon, skillIconLabels } from "../skill-icon";
import styles from "./skills-editor.module.css";

export function SkillsEditor({ value, onChange }: { value: Skill[]; onChange: (skills: Skill[]) => void }) {
  function update(id: string, patch: Partial<Skill>) { onChange(value.map(skill => skill.id === id ? { ...skill, ...patch } : skill)); }
  function move(index: number, direction: number) {
    const next = [...value];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    onChange(next);
  }
  return <div className={styles.editor}>
    <div className={styles.heading}><h3>Kỹ năng</h3><span>{value.length}/{maxSkills}</span></div>
    <p className="help-text">Hiển thị bên dưới phần giới thiệu trên trang chủ và trang Giới thiệu. Chọn icon, nhập tên và mô tả ngắn cho từng kỹ năng.</p>
    <ol className={styles.rows}>
      {value.map((skill, index) => <li key={skill.id} className={styles.row}>
        <div className={styles.rowHeading}><span>Kỹ năng {index + 1}</span><div className={styles.actions}>
          <button type="button" className={styles.action} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Đưa kỹ năng ${index + 1} lên`}><ArrowUp size={16} /></button>
          <button type="button" className={styles.action} disabled={index === value.length - 1} onClick={() => move(index, 1)} aria-label={`Đưa kỹ năng ${index + 1} xuống`}><ArrowDown size={16} /></button>
          <button type="button" className={`${styles.action} ${styles.remove}`} onClick={() => onChange(value.filter(item => item.id !== skill.id))} aria-label={`Xóa kỹ năng ${index + 1}`}><Trash2 size={16} /></button>
        </div></div>
        <div className={styles.fields}>
          <label>Icon<div className={styles.iconSelect}><SkillIcon name={skill.icon} size={20} /><select value={skill.icon} onChange={event => update(skill.id, { icon: event.target.value as SkillIconName })}>{skillIcons.map(icon => <option key={icon} value={icon}>{skillIconLabels[icon]}</option>)}</select></div></label>
          <label>Tên kỹ năng<input required maxLength={80} value={skill.title} placeholder="Ví dụ: Nhiếp ảnh" onChange={event => update(skill.id, { title: event.target.value })} /></label>
        </div>
        <label>Mô tả ngắn<textarea rows={2} maxLength={240} value={skill.description} placeholder="Ví dụ: Ánh sáng, bố cục & hình ảnh" onChange={event => update(skill.id, { description: event.target.value })} /></label>
      </li>)}
    </ol>
    {!value.length && <p className="help-text">Chưa có kỹ năng. Mục này sẽ được ẩn trên website.</p>}
    <button className="button" type="button" disabled={value.length >= maxSkills} onClick={() => onChange([...value, { id: crypto.randomUUID(), icon: "camera", title: "", description: "" }])}><Plus size={16} />Thêm kỹ năng</button>
  </div>;
}
