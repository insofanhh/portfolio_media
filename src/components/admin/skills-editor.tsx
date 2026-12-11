"use client";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { maxSkills, skillIcons, type Skill, type SkillIconName } from "@/lib/skills";
import { SkillIcon, skillIconLabels } from "../skill-icon";
import styles from "./skills-editor.module.css";

const labels = {
  skills: { title: "Kỹ năng", item: "kỹ năng", field: "Tên kỹ năng", example: "Ví dụ: Nhiếp ảnh", description: "Ví dụ: Ánh sáng, bố cục & hình ảnh", help: "Hiển thị bên dưới phần giới thiệu trên trang chủ và trang Giới thiệu. Chọn icon, nhập tên và mô tả ngắn cho từng kỹ năng.", icon: "camera" },
  equipment: { title: "Thiết bị", item: "thiết bị", field: "Tên thiết bị", example: "Tên máy ảnh, ống kính, micro…", description: "Mô tả cách bạn sử dụng thiết bị (tùy chọn)", help: "Liệt kê các thiết bị bạn biết sử dụng. Tối đa 12 thiết bị.", icon: "camera" },
  applications: { title: "Ứng dụng", item: "ứng dụng", field: "Tên ứng dụng", example: "Tên phần mềm hoặc ứng dụng…", description: "Công việc bạn thực hiện với ứng dụng (tùy chọn)", help: "Liệt kê các ứng dụng bạn biết sử dụng. Tối đa 12 ứng dụng.", icon: "monitor" },
} as const;

export function SkillsEditor({ value, onChange, kind = "skills" }: { value: Skill[]; onChange: (skills: Skill[]) => void; kind?: keyof typeof labels }) {
  const text = labels[kind];
  const Heading = kind === "skills" ? "h3" : "h4";
  function update(id: string, patch: Partial<Skill>) { onChange(value.map(skill => skill.id === id ? { ...skill, ...patch } : skill)); }
  function move(index: number, direction: number) {
    const next = [...value];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    onChange(next);
  }
  return <div className={styles.editor} role="group" aria-label={text.title}>
    <div className={styles.heading}><Heading>{text.title}</Heading><span>{value.length}/{maxSkills}</span></div>
    <p className="help-text">{text.help}</p>
    <ol className={styles.rows}>
      {value.map((skill, index) => <li key={skill.id} className={styles.row}>
        <div className={styles.rowHeading}><span>{text.title} {index + 1}</span><div className={styles.actions}>
          <button type="button" className={styles.action} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Đưa ${text.item} ${index + 1} lên`}><ArrowUp size={16} /></button>
          <button type="button" className={styles.action} disabled={index === value.length - 1} onClick={() => move(index, 1)} aria-label={`Đưa ${text.item} ${index + 1} xuống`}><ArrowDown size={16} /></button>
          <button type="button" className={`${styles.action} ${styles.remove}`} onClick={() => onChange(value.filter(item => item.id !== skill.id))} aria-label={`Xóa ${text.item} ${index + 1}`}><Trash2 size={16} /></button>
        </div></div>
        <div className={styles.fields}>
          <label>Icon<div className={styles.iconSelect}><SkillIcon name={skill.icon} size={20} /><select value={skill.icon} onChange={event => update(skill.id, { icon: event.target.value as SkillIconName })}>{skillIcons.map(icon => <option key={icon} value={icon}>{skillIconLabels[icon]}</option>)}</select></div></label>
          <label>{text.field}<input required maxLength={80} value={skill.title} placeholder={text.example} onChange={event => update(skill.id, { title: event.target.value })} /></label>
        </div>
        <label>Mô tả ngắn<textarea rows={2} maxLength={240} value={skill.description} placeholder={text.description} onChange={event => update(skill.id, { description: event.target.value })} /></label>
      </li>)}
    </ol>
    {!value.length && <p className="help-text">Chưa có {text.item}. Mục này sẽ được ẩn trên website.</p>}
    <button className="button" type="button" disabled={value.length >= maxSkills} onClick={() => onChange([...value, { id: crypto.randomUUID(), icon: text.icon, title: "", description: "" }])}><Plus size={16} />Thêm {text.item}</button>
  </div>;
}
