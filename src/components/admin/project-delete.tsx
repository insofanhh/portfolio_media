"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { api } from "@/lib/client-api";

interface ProjectDeleteProps {
  id: string;
  title: string;
  revision: number;
}

export function ProjectDelete({ id, title, revision }: ProjectDeleteProps) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);

  async function remove() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true); setError("");
    try {
      await api(`/api/admin/projects/${id}`, { method: "DELETE", body: JSON.stringify({ revision }) });
      dialog.current?.close();
      setDeleted(true);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Chưa xóa được dự án. Vui lòng thử lại.");
    } finally { submitting.current = false; setPending(false); }
  }

  return <>
    <button ref={trigger} type="button" className="project-delete-trigger" disabled={deleted} aria-label={`Xóa dự án ${title}`} onClick={() => { setError(""); dialog.current?.showModal(); }}>
      <Trash2 size={15} aria-hidden="true" /><span>{deleted ? "Đã xóa" : "Xóa"}</span>
    </button>
    <dialog ref={dialog} className="project-delete-dialog" aria-labelledby={`delete-title-${id}`} aria-describedby={`delete-description-${id}`} aria-busy={pending} onCancel={event => { if (submitting.current) event.preventDefault(); }} onClose={() => trigger.current?.focus({ preventScroll: true })}>
      <div className="project-delete-symbol"><Trash2 size={24} aria-hidden="true" /></div>
      <h2 id={`delete-title-${id}`}>Xóa dự án?</h2>
      <p className="project-delete-name">{title}</p>
      <p id={`delete-description-${id}`}>Dự án sẽ được gỡ khỏi website ngay và xóa vĩnh viễn cùng ảnh, video đi kèm. Media đang dùng ở dự án khác sẽ được giữ lại.</p>
      <p className="project-delete-note">Tệp được dọn tự động trong nền. Bạn không cần chờ hoặc gỡ xuất bản trước.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="project-delete-actions">
        <button type="button" className="button button-light" autoFocus disabled={pending} onClick={() => dialog.current?.close()}>Hủy</button>
        <button type="button" className="button project-delete-confirm" disabled={pending} onClick={() => void remove()}>{pending ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}{pending ? "Đang xóa…" : "Xóa dự án và media"}</button>
      </div>
    </dialog>
  </>;
}
