"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, Trash2 } from "lucide-react";
import { api } from "@/lib/client-api";

interface ProjectDeleteProps {
  id: string;
  title: string;
  revision: number;
  status: string;
  publicationState: string;
}

export function ProjectDelete({ id, title, revision, status, publicationState }: ProjectDeleteProps) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);
  const blocked = ["QUEUED", "PUBLISHING"].includes(publicationState)
    ? "Dự án đang xử lý xuất bản. Vui lòng chờ hoàn tất rồi thử lại."
    : status === "PUBLISHED" ? "Hãy mở dự án và gỡ xuất bản trước khi xóa." : "";

  async function remove() {
    if (submitting.current || blocked) return;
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
      <p id={`delete-description-${id}`}>{blocked || "Dự án và nội dung mô tả sẽ bị xóa vĩnh viễn. Ảnh và video vẫn được giữ trong Thư viện media để sử dụng lại."}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="project-delete-actions">
        <button type="button" className="button button-light" autoFocus disabled={pending} onClick={() => dialog.current?.close()}>{blocked ? "Đóng" : "Hủy"}</button>
        {blocked ? <Link className="button button-dark" href={`/admin/projects/${id}`}>Mở dự án</Link> : <button type="button" className="button project-delete-confirm" disabled={pending} onClick={() => void remove()}>{pending ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}{pending ? "Đang xóa…" : "Xóa vĩnh viễn"}</button>}
      </div>
    </dialog>
  </>;
}
