"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Eye, Film, ImageIcon, LoaderCircle, RotateCcw, Save, Trash2 } from "lucide-react";
import type { AdminBackstage } from "@/lib/admin-types";
import { api } from "@/lib/client-api";
import { adminMediaView } from "@/lib/admin-media-view";
import { MediaImage } from "../media-image";
import { MediaModal } from "../media-modal";
import { UploadPanel } from "./upload-panel";
import { StatusBadge } from "./status-badge";
import styles from "./backstage-manager.module.css";

function BackstageCard({ entry, onChange, onPreview }: { entry: AdminBackstage; onChange: () => Promise<void>; onPreview: () => void }) {
  const [form, setForm] = useState({ title: entry.title, alt: entry.alt, caption: entry.caption, sortOrder: entry.sortOrder, visible: entry.visible, revision: entry.revision });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = entry.visible && entry.publishedRevision !== entry.revision;
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try { await api(`/api/admin/backstage/${entry.id}`, { method: "PATCH", body: JSON.stringify(form) }); await onChange(); }
    catch (error) { setError(error instanceof Error ? error.message : "Chưa lưu được hậu trường."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm(`Xóa “${entry.title}” khỏi Hậu trường? Media không dùng ở nơi khác sẽ chuyển vào thùng rác 7 ngày.`)) return;
    setBusy(true); setError("");
    try { await api(`/api/admin/backstage/${entry.id}`, { method: "DELETE", body: JSON.stringify({ revision: entry.revision }) }); await onChange(); }
    catch (error) { setError(error instanceof Error ? error.message : "Chưa xóa được hậu trường."); }
    finally { setBusy(false); }
  }
  async function retry() {
    setBusy(true); setError("");
    try { await api("/api/admin/media", { method: "POST", body: JSON.stringify({ mediaId: entry.mediaId, action: "retry" }) }); await onChange(); }
    catch (error) { setError(error instanceof Error ? error.message : "Chưa xử lý lại được media."); }
    finally { setBusy(false); }
  }
  return <article className={styles.card}>
    <button className={styles.preview} disabled={entry.media.status !== "READY"} onClick={onPreview} aria-label={`Xem hậu trường ${entry.title}`}>
      {entry.media.status === "READY" ? <MediaImage media={adminMediaView(entry.media)} sizes="(max-width: 750px) 90vw, 400px" /> : entry.media.mime.startsWith("video/") ? <Film size={32} /> : <ImageIcon size={32} />}
      <span>{entry.media.mime.startsWith("video/") ? "VIDEO" : "ẢNH"}</span>
    </button>
    <div className={styles.body}>
      <div className={styles.state}><StatusBadge status={entry.media.status} /><span>{!entry.visible ? "Đã ẩn" : entry.publicationError ? "Cần thử xuất bản lại" : pending ? "Đang chuẩn bị hiển thị" : "Đang hiển thị"}</span></div>
      {(entry.media.error || entry.publicationError) && <p role="alert" className="form-error">{entry.media.error || entry.publicationError}</p>}
      <form onSubmit={save}>
        <fieldset disabled={busy} className={styles.fields}>
          <label>Tiêu đề<input required maxLength={150} value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label>
          <label>Văn bản thay thế<input maxLength={180} value={form.alt} onChange={event => setForm({ ...form, alt: event.target.value })} /></label>
          <label>Caption<textarea rows={3} maxLength={1000} value={form.caption} onChange={event => setForm({ ...form, caption: event.target.value })} /></label>
          <label>Thứ tự hiển thị<input type="number" min={0} max={10000} value={form.sortOrder} onChange={event => setForm({ ...form, sortOrder: Number(event.target.value) })} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={form.visible} onChange={event => setForm({ ...form, visible: event.target.checked })} />Hiển thị công khai sau khi xử lý xong</label>
          <p className="help-text">Số nhỏ xuất hiện trước. Media mới cùng thứ tự xuất hiện trước.</p>
          <div className={styles.actions}><button className="button button-dark">{busy ? <LoaderCircle className="spin" size={15} /> : <Save size={15} />}Lưu thay đổi</button><button className="icon-button danger-text" type="button" onClick={() => void remove()} aria-label={`Xóa hậu trường ${entry.title}`}><Trash2 size={18} /></button></div>
        </fieldset>
      </form>
      {entry.media.status === "FAILED" && <button className="text-link" disabled={busy} onClick={() => void retry()}><RotateCcw size={14} />Thử xử lý lại</button>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </article>;
}

export function BackstageManager({ initial, initialCursor }: { initial: AdminBackstage[]; initialCursor: string | null }) {
  const [items, setItems] = useState(initial);
  const [cursor, setCursor] = useState(initialCursor);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const refresh = useCallback(async (append = false, after?: string) => {
    const result = await api<{ items: AdminBackstage[]; nextCursor: string | null }>(`/api/admin/backstage?q=${encodeURIComponent(query)}${after ? `&cursor=${after}` : ""}`);
    setItems(current => append ? [...current, ...result.items.filter(item => !current.some(row => row.id === item.id))] : result.items); setCursor(result.nextCursor);
  }, [query]);
  const working = items.some(entry => ["UPLOADING", "QUEUED", "PROCESSING"].includes(entry.media.status) || entry.visible && !entry.publicationError && entry.publishedRevision !== entry.revision);
  useEffect(() => { if (!working) return; const timer = setInterval(() => { void refresh().catch(() => {}); }, 4000); return () => clearInterval(timer); }, [working, refresh]);
  const reload = async () => { try { setError(""); await refresh(); } catch { setError("Chưa tải được danh sách hậu trường."); } };
  const ready = items.filter(entry => entry.media.status === "READY");
  const selected = ready.findIndex(entry => entry.id === selectedId);
  return <><UploadPanel backstage onChange={() => { void reload(); }} /><p className="help-text">Ảnh/video bật hiển thị sẽ tự xuất bản sau khi tối ưu. Hậu trường trong dự án vẫn quản lý tại dự án tương ứng.</p>
    <div className="library-toolbar"><form className="library-search" onSubmit={event => { event.preventDefault(); void reload(); }}><input aria-label="Tìm hậu trường" placeholder="Tìm tiêu đề hoặc tên tệp..." value={query} onChange={event => setQuery(event.target.value)} /><button className="button button-light">Tìm</button></form><button className="text-link" onClick={() => void reload()}><RotateCcw size={14} />Làm mới</button></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    <div className={styles.grid}>{items.map(entry => <BackstageCard key={`${entry.id}:${entry.revision}`} entry={entry} onChange={async () => { await reload(); setNotice("Đã cập nhật hậu trường."); }} onPreview={() => setSelectedId(entry.id)} />)}</div>
    {!items.length && <div className="admin-panel admin-empty"><Eye size={30} strokeWidth={1} /><p>Chưa có hậu trường độc lập. Upload ảnh hoặc video để bắt đầu.</p></div>}
    {cursor && <div className="load-more"><button className="button button-light" onClick={() => { void refresh(true, cursor).catch(() => setError("Chưa tải thêm được hậu trường.")); }}>Xem thêm</button></div>}
    <MediaModal items={ready.map(entry => ({ ...adminMediaView(entry.media), alt: entry.alt || entry.title, caption: entry.caption }))} index={selected >= 0 ? selected : null} onChange={index => setSelectedId(ready[index].id)} onClose={() => setSelectedId(null)} title={selected >= 0 ? ready[selected].title : undefined} projectTitle="Hậu trường độc lập" />
  </>;
}
