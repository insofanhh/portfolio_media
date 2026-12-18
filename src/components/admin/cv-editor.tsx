"use client";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { buildCvDocument, cvSchema, type CvEntry, type CvProject, type CvSettings } from "@/lib/cv";
import type { Settings } from "@/lib/types";
import { CvDownloadButton } from "../cv-download-button";
import styles from "./cv-editor.module.css";

const groups = {
  experience: { title: "Kinh nghiệm làm việc", item: "kinh nghiệm", primary: "Vị trí / vai trò", secondary: "Công ty / đơn vị / freelance", description: "Mỗi dòng một ý: công việc đã thực hiện, sản phẩm bàn giao hoặc kết quả cụ thể. Chỉ ghi số liệu bạn có thể xác nhận." },
  education: { title: "Học vấn", item: "học vấn", primary: "Bằng cấp / chuyên ngành", secondary: "Trường / cơ sở đào tạo", description: "Kiến thức liên quan, đồ án hoặc thành tích học tập (tùy chọn)." },
  certifications: { title: "Chứng chỉ & đào tạo", item: "chứng chỉ", primary: "Tên chứng chỉ / khóa học", secondary: "Đơn vị cấp / đào tạo", description: "Nội dung đào tạo hoặc năng lực đạt được (tùy chọn)." },
} as const;

function EntryList({ kind, value, onChange }: { kind: keyof typeof groups; value: CvEntry[]; onChange: (entries: CvEntry[]) => void }) {
  const labels = groups[kind];
  function update(id: string, patch: Partial<CvEntry>) { onChange(value.map(item => item.id === id ? { ...item, ...patch } : item)); }
  function move(index: number, direction: number) {
    const next = [...value]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; onChange(next);
  }
  return <section className={styles.group} aria-label={labels.title}>
    <div className={styles.heading}><h3>{labels.title}</h3><span>{value.length}/12</span></div>
    <p className="help-text">Xếp mục gần nhất lên đầu. Mục chưa thêm sẽ được ẩn khỏi CV.</p>
    <ol className={styles.entries}>{value.map((entry, index) => <li key={entry.id}>
      <div className={styles.heading}><h4>{labels.title} {index + 1}</h4><div className={styles.actions}>
        <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Đưa ${labels.item} ${index + 1} lên`}><ArrowUp size={16} /></button>
        <button type="button" disabled={index === value.length - 1} onClick={() => move(index, 1)} aria-label={`Đưa ${labels.item} ${index + 1} xuống`}><ArrowDown size={16} /></button>
        <button type="button" onClick={() => onChange(value.filter(item => item.id !== entry.id))} aria-label={`Xóa ${labels.item} ${index + 1}`}><Trash2 size={16} /></button>
      </div></div>
      <div className="form-pair"><label>{labels.primary}<input value={entry.title} required maxLength={140} onChange={event => update(entry.id, { title: event.target.value })} /></label><label>{labels.secondary}<input value={entry.subtitle} maxLength={140} onChange={event => update(entry.id, { subtitle: event.target.value })} /></label></div>
      <label>Thời gian<input value={entry.period} maxLength={80} placeholder="Ví dụ: 06/2024 - Hiện tại" onChange={event => update(entry.id, { period: event.target.value })} /></label>
      <label>Mô tả & kết quả<textarea value={entry.description} rows={4} maxLength={2000} onChange={event => update(entry.id, { description: event.target.value })} /><span className="help-text">{labels.description}</span></label>
    </li>)}</ol>
    <button type="button" className="button button-outline" disabled={value.length >= 12} onClick={() => onChange([...value, { id: crypto.randomUUID(), title: "", subtitle: "", period: "", description: "" }])}><Plus size={16} />Thêm {labels.item}</button>
  </section>;
}

export function CvEditor({ settings, projects, disabled, onChange }: { settings: Settings; projects: CvProject[]; disabled: boolean; onChange: (cv: CvSettings) => void }) {
  const cv = settings.cv;
  const eligible = projects.filter(project => !project.isDemo);
  const valid = cvSchema.safeParse(cv).success;
  const unavailable = cv.projectIds.filter(id => !eligible.some(project => project.id === id));
  function change<K extends keyof CvSettings>(key: K, value: CvSettings[K]) { onChange({ ...cv, [key]: value }); }
  function toggleProject(id: string) { change("projectIds", cv.projectIds.includes(id) ? cv.projectIds.filter(value => value !== id) : [...cv.projectIds, id]); }
  const chosen = cv.projectIds.flatMap(id => eligible.find(project => project.id === id) || []);
  return <div className="admin-panel"><div className="panel-title"><h2>CV & hồ sơ ứng tuyển</h2><span>PDF A4 · Tiếng Việt</span></div>
    <p className="help-text">CV dùng ảnh profile, họ tên, liên hệ, kỹ năng, thiết bị và ứng dụng từ cài đặt website. Các mục dưới đây chỉ xuất hiện trong CV. Nội dung CV được công khai sau khi lưu.</p>
    <fieldset disabled={disabled}>
      <label>Chức danh trên CV<input value={cv.headline} maxLength={100} placeholder={settings.profession} onChange={event => change("headline", event.target.value)} /><span className="help-text">Để trống để dùng chức danh hiện tại.</span></label>
      <label>Tóm tắt chuyên môn<textarea value={cv.summary} rows={4} maxLength={1500} placeholder={settings.bio} onChange={event => change("summary", event.target.value)} /><span className="help-text">Nêu thế mạnh, lĩnh vực sản xuất và giá trị bạn đóng góp trong 3-4 câu. Để trống để dùng giới thiệu ngắn.</span></label>
      <label className="checkbox-label"><input type="checkbox" checked={cv.includeDateOfBirth} onChange={event => change("includeDateOfBirth", event.target.checked)} />Hiển thị ngày sinh trên CV</label>
      {(Object.keys(groups) as (keyof typeof groups)[]).map(kind => <EntryList key={kind} kind={kind} value={cv[kind]} onChange={entries => change(kind, entries)} />)}
      <label>Ngoại ngữ<textarea value={cv.languages} rows={3} maxLength={800} placeholder="Mỗi dòng một ngôn ngữ và mức độ sử dụng thực tế." onChange={event => change("languages", event.target.value)} /></label>
      <label>Thành tích & ghi nhận<textarea value={cv.achievements} rows={4} maxLength={2000} placeholder="Giải thưởng, tác phẩm được chọn hoặc kết quả có thể xác nhận. Để trống nếu chưa có." onChange={event => change("achievements", event.target.value)} /></label>
      <section className={styles.group} aria-label="Dự án trong CV"><h3>Dự án tiêu biểu</h3>
        <label className="checkbox-label"><input type="checkbox" checked={cv.includeProjects} onChange={event => change("includeProjects", event.target.checked)} />Đưa dự án vào CV, kèm link xem tác phẩm</label>
        {cv.includeProjects && <><p className="help-text">Chọn tối đa 4 dự án đã xuất bản. Không chọn sẽ tự lấy 3 dự án đầu theo thứ tự hiển thị, bỏ qua tác phẩm minh họa.</p>
          <div className={styles.projectChoices}>{eligible.map(project => <label className="checkbox-label" key={project.id}><input type="checkbox" checked={cv.projectIds.includes(project.id)} disabled={!cv.projectIds.includes(project.id) && cv.projectIds.length >= 4} onChange={() => toggleProject(project.id)} />{project.title}</label>)}</div>
          {unavailable.map(id => <label key={id} className="checkbox-label"><input type="checkbox" checked onChange={() => toggleProject(id)} />Dự án không còn khả dụng - bỏ chọn để chọn tác phẩm khác</label>)}
          {!eligible.length && <p className="help-text">Dự án sẽ xuất hiện sau khi bạn xuất bản tác phẩm thực tế.</p>}
          {!!chosen.length && <ol className={styles.projectOrder}>{chosen.map((project, index) => <li key={project.id}><span>{index + 1}. {project.title}</span><div className={styles.actions}><button type="button" aria-label={`Đưa dự án ${index + 1} lên`} disabled={index === 0} onClick={() => { const next = [...cv.projectIds]; const actual = next.indexOf(project.id); const before = next.indexOf(chosen[index - 1].id); [next[actual], next[before]] = [next[before], next[actual]]; change("projectIds", next); }}><ArrowUp size={16} /></button></div></li>)}</ol>}
        </>}
      </section>
    </fieldset>
    <div className={styles.preview}><CvDownloadButton document={buildCvDocument(settings, projects, typeof window === "undefined" ? "https://portfolio.example" : window.location.origin)} disabled={disabled || !valid} className="button button-outline" label="Tải PDF bản đang sửa" /><a className="text-link" href="/cv" target="_blank" rel="noopener noreferrer">Xem CV đã lưu <ExternalLink size={15} /></a></div>
    {!valid && <p className="help-text">Hoàn tất tên các mục đã thêm và kiểm tra độ dài nội dung trước khi tải PDF.</p>}
    <p className="help-text">PDF tự ngắt trang theo nội dung. Lưu thay đổi để cập nhật CV trên nút Tải CV ngoài website.</p>
  </div>;
}
