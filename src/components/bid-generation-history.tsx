"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Entry = {
  id: string;
  attempt: number;
  model: string;
  status: string;
  prompt: string;
  response: string | null;
  reason: string | null;
  httpStatus: number | null;
  finishReason: string | null;
  durationMs: number;
  createdAt: string;
};

const labels: Record<string, string> = {
  SUCCESS: "Payload valid",
  REVIEW: "Payload valid, perlu review",
  RETRY: "Perlu percobaan ulang",
  FAILED: "Gagal",
  CANCELLED: "Dibatalkan",
};

const date = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "medium",
  timeStyle: "medium",
});

export function BidGenerationHistory({ projectId }: { projectId: number }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void api<Entry[]>(
      `/bids/projects/${projectId}/generation-logs?page=${page}&limit=5`,
    )
      .then((rows) => {
        if (active) setEntries(rows);
      })
      .catch((error: unknown) => {
        if (active)
          setError(
            error instanceof Error ? error.message : "Riwayat gagal dimuat.",
          );
      });
    return () => {
      active = false;
    };
  }, [open, page, projectId, refresh]);

  function changePage(next: number) {
    setEntries(null);
    setError("");
    setPage(next);
    setRefresh((value) => value + 1);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value) changePage(1);
        setOpen(value);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">Riwayat generasi AI</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Riwayat generasi AI · Proyek #{projectId}</DialogTitle>
          <DialogDescription>
            Prompt, respons, dan hasil validasi untuk setiap percobaan yang
            tercatat.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert">
            {error}{" "}
            <Button variant="outline" onClick={() => changePage(page)}>
              Coba lagi
            </Button>
          </p>
        )}
        {!entries && !error && <p role="status">Memuat riwayat…</p>}
        {entries?.length === 0 && (
          <p>
            {page === 1
              ? "Belum ada percobaan yang tercatat."
              : "Tidak ada percobaan berikutnya."}
          </p>
        )}
        {entries?.map((entry) => (
          <section
            className="min-w-0 space-y-2 rounded-md border p-3"
            key={entry.id}
          >
            <h3 className="font-semibold">
              {labels[entry.status] || entry.status} · Percobaan {entry.attempt}
            </h3>
            <p className="field-help">
              {date.format(new Date(entry.createdAt))} WIB · {entry.model} ·{" "}
              {(entry.durationMs / 1000).toFixed(1)} dtk
              {entry.httpStatus ? ` · HTTP ${entry.httpStatus}` : ""}
              {entry.finishReason ? ` · ${entry.finishReason}` : ""}
            </p>
            {entry.reason && (
              <p className="whitespace-pre-wrap break-words">{entry.reason}</p>
            )}
            <details>
              <summary>Prompt AI</summary>
              <pre className="bid-payload">{entry.prompt}</pre>
            </details>
            <details>
              <summary>Respons AI</summary>
              <pre className="bid-payload">
                {entry.response ?? "Respons tidak tersedia."}
              </pre>
            </details>
          </section>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => changePage(page - 1)}
          >
            Lebih baru
          </Button>
          <Button
            variant="outline"
            disabled={entries?.length !== 5}
            onClick={() => changePage(page + 1)}
          >
            Lebih lama
          </Button>
          <Button variant="outline" onClick={() => changePage(1)}>
            Segarkan
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
