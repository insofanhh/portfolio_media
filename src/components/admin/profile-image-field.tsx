"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Trash2, UserRound } from "lucide-react";
import type { PublicMedia } from "@/lib/types";
import type { AdminMedia } from "@/lib/admin-types";
import { api } from "@/lib/client-api";
import { adminMediaView } from "@/lib/admin-media-view";
import { MediaImage } from "../media-image";

export function ProfileImageField({ image, disabled, onChange, onBusy }: { image: PublicMedia | null; disabled: boolean; onChange: (media: PublicMedia | null) => void; onBusy: (busy: boolean) => void }) {
  const [busy, setBusy] = useState(false), [status, setStatus] = useState(""), [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function upload(file?: File) {
    if (!file || busy) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 50 * 1024 ** 2) { setError("Chọn ảnh JPG, PNG hoặc WebP, tối đa 50 MB."); return; }
    const aborter = new AbortController(); controller.current = aborter;
    setBusy(true); onBusy(true); setStatus("Đang chuẩn bị upload…");
    try {
      const reservation = await api<{ mediaId: string; sessionId: string; driver: string }>("/api/admin/uploads", { method: "POST", body: JSON.stringify({ name: file.name, mime: file.type, size: file.size }), signal: aborter.signal });
      if (reservation.driver === "r2") {
        const { uploadToR2 } = await import("@/lib/r2-upload-client");
        await uploadToR2(file, reservation.sessionId, aborter.signal, percent => setStatus(`Đang tải ảnh: ${percent}%`));
      } else {
        await api(`/api/admin/uploads/local/${reservation.mediaId}`, { method: "PUT", body: file, headers: { "Content-Type": file.type }, signal: aborter.signal });
      }
      setStatus("Đã tải lên · Đang tối ưu ảnh…");
      const start = Date.now();
      while (Date.now() - start < 180_000) {
        aborter.signal.throwIfAborted();
        const media = await api<AdminMedia>(`/api/admin/media/${reservation.mediaId}`, { signal: aborter.signal });
        if (media.status === "READY") { onChange(adminMediaView(media)); setStatus("Ảnh đã sẵn sàng. Bấm Lưu thay đổi để hiển thị trên About."); return; }
        if (["FAILED", "DELETING"].includes(media.status)) throw new Error(media.error || "Chưa xử lý được ảnh. Vui lòng thử lại.");
        await new Promise(resolve => setTimeout(resolve, 2500));
      }
      throw new Error("Ảnh đang xử lý lâu hơn dự kiến. Bạn có thể kiểm tra trong Thư viện media rồi thử lại.");
    } catch (error) { if (!aborter.signal.aborted) { setStatus(""); setError(error instanceof Error ? error.message : "Chưa tải được ảnh profile."); } }
    finally { if (!aborter.signal.aborted) { setBusy(false); onBusy(false); } }
  }
  return <div className="profile-image-field"><div className="profile-image-preview">{image ? <MediaImage media={image} fit="cover" sizes="160px" /> : <UserRound size={42} strokeWidth={1.25} aria-hidden="true" />}</div><div className="profile-image-controls"><h3>Ảnh profile</h3><p>Ảnh chân dung hiển thị trên trang Giới thiệu. Nên dùng ảnh dọc, rõ nét.</p><div className="profile-image-actions"><label className="button button-light file-picker">{busy ? <LoaderCircle size={16} className="spin" /> : <ImagePlus size={16} />}{image ? "Đổi ảnh" : "Upload ảnh profile"}<input type="file" aria-label="Upload ảnh profile" accept="image/jpeg,image/png,image/webp" disabled={disabled || busy} onChange={event => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label>{image && <button type="button" className="text-link danger-text" disabled={disabled || busy} onClick={() => { onChange(null); setError(""); setStatus("Bấm Lưu thay đổi để gỡ ảnh khỏi About."); }}><Trash2 size={14} />Gỡ ảnh</button>}</div><small>JPG, PNG, WebP · Tối đa 50 MB · Tự tạo các kích thước tối ưu.</small>{status && <p className="help-text" role="status">{status}</p>}{error && <p className="form-error" role="alert">{error}</p>}</div></div>;
}
