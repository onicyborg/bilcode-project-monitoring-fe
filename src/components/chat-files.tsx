"use client";
import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type ChatFile = {
  name: string;
  url: string;
  kind: "image" | "video" | "file";
};
export async function uploadFile(thread: number, file: File) {
  const base = `/chat/threads/${thread}`;
  const meta = {
    filename: file.name,
    mime_type: file.type || "application/octet-stream",
    size: file.size,
  };
  const signed = await api<{ direct: boolean; url: string; ticket: string }>(
    base + "/presign",
    "POST",
    meta,
  ).catch(() => null);
  if (signed?.direct) {
    let uploaded = false;
    try {
      const res = await fetch(signed.url, {
        method: "PUT",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        headers: { "Content-Type": meta.mime_type },
        body: file,
        signal: AbortSignal.timeout(180000),
      });
      uploaded = res.ok;
    } catch {}
    if (uploaded)
      return (
        await api<{ file: string }>(base + "/complete", "POST", {
          ticket: signed.ticket,
        })
      ).file;
  }
  // Leave room for multipart headers under the deployed 256 KiB proxy limit.
  const chunkSize = 192 * 1024;
  if (file.size > chunkSize) {
    const { key } = await api<{ key: string }>(base + "/uploads", "POST", meta);
    const prefix = base + "/uploads/" + key;
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const chunk = new FormData();
      chunk.append("file", file.slice(offset, offset + chunkSize), "part");
      await api(prefix + "/chunks/" + offset, "POST", chunk);
    }
    return (await api<{ file: string }>(prefix + "/finish", "POST")).file;
  }
  const form = new FormData();
  form.append("file", file);
  return (await api<{ file: string }>(base + "/upload", "POST", form)).file;
}

export function AttachmentCard({ file }: { file: ChatFile | string }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (typeof file === "string")
    return <span className="room-file">{file}</span>;
  async function download(a: ChatFile) {
    setBusy(true);
    setError("");
    try {
      let blob: Blob;
      try {
        const r = await fetch(a.url, {
          credentials: "omit",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(120000),
        });
        if (!r.ok) throw Error();
        blob = await r.blob();
      } catch {
        blob = await api<Blob>("/chat/download", "POST", { url: a.url }, true);
      }
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = a.name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError("Unduhan gagal. Segarkan percakapan lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="room-file">
      {file.kind === "image" && file.url && (
        <Dialog>
          <DialogTrigger asChild>
            <button
              className="room-preview"
              aria-label={"Perbesar " + file.name}
            >
              <img
                src={file.url}
                alt={file.name}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            </button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>{file.name}</DialogTitle>
            <img
              className="room-full-image"
              src={file.url}
              alt={file.name}
              referrerPolicy="no-referrer"
            />
          </DialogContent>
        </Dialog>
      )}
      {file.kind === "video" && file.url && (
        <video controls playsInline preload="metadata" src={file.url} />
      )}
      <button
        className="room-download"
        disabled={busy || !file.url}
        onClick={() => void download(file)}
        type="button"
      >
        <FileText size={18} />
        <span>{busy ? "Mengunduh…" : file.name}</span>
        <Download size={16} />
      </button>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
