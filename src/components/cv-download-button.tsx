"use client";
import { useRef, useState } from "react";
import { Download, LoaderCircle } from "lucide-react";
import type { CvDocument } from "@/lib/cv";

export function CvDownloadButton({ document, className = "button button-dark", label = "Tải CV", disabled = false }: { document?: CvDocument; className?: string; label?: string; disabled?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  async function download() {
    if (busy.current || disabled) return;
    busy.current = true; setPending(true); setError("");
    try {
      const renderer = import("@/lib/cv-pdf");
      let data = document;
      if (!data) {
        const response = await fetch("/api/cv", { cache: "no-store" });
        if (!response.ok) throw new Error("Chưa tải được CV. Vui lòng thử lại.");
        data = await response.json() as CvDocument;
      }
      await (await renderer).downloadCv(data);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Chưa tạo được CV. Vui lòng thử lại."); }
    finally { busy.current = false; setPending(false); }
  }
  return <span className="cv-download"><button type="button" className={className} disabled={pending || disabled} aria-busy={pending} aria-label={pending ? "Đang tạo CV PDF" : undefined} onClick={() => void download()}>{label}{pending ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}</button>{error && <span className="cv-download-error" role="alert">{error} <a href="/cv">Xem CV</a></span>}</span>;
}
