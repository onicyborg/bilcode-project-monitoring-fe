"use client";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

export type EditableProject = {
  projectId: number;
  title: string;
  version: string;
  draft?: {
    version: string;
    revision?: number;
    proposalPayload: unknown;
    reviewNotes?: unknown;
    analysis?: unknown;
  } | null;
};
export function BidEditor({
  project,
  onClose,
  onSaved,
  onUnauthorized,
}: {
  project: EditableProject;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onUnauthorized: () => void;
}) {
  const [value, setValue] = useState(
    JSON.stringify(project.draft?.proposalPayload ?? {}, null, 2),
  );
  const [reviewed, setReviewed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  let syntaxError = "";
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      syntaxError = "Payload harus berupa objek JSON.";
  } catch {
    syntaxError = "JSON belum valid. Periksa koma, tanda kutip, dan kurung.";
  }
  async function save() {
    if (saving || syntaxError || !reviewed) return;
    setSaving(true);
    setError("");
    try {
      await api(`/bids/projects/${project.projectId}/draft`, "PUT", {
        version: project.version,
        revision: project.draft?.revision ?? 0,
        payloadJson: value,
        reviewed: true,
      });
      await onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onUnauthorized();
      setError(e instanceof Error ? e.message : "Payload gagal disimpan.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent
        className="bid-editor-dialog"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          if (saving) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>Review payload · {project.title}</DialogTitle>
          <DialogDescription>
            Periksa sumber dan lingkup, lalu edit JSON. Menyimpan draft tidak
            mengirim penawaran.
          </DialogDescription>
        </DialogHeader>
        <div className="bid-editor-scroll">
          {Array.isArray(project.draft?.reviewNotes) &&
            project.draft.reviewNotes.length > 0 && (
              <div className="notice">
                <ul>
                  {project.draft.reviewNotes.map((n, i) => (
                    <li key={i}>{String(n)}</li>
                  ))}
                </ul>
              </div>
            )}
          {project.draft?.analysis != null && (
            <details>
              <summary>Bukti analisis dan kebutuhan lampiran</summary>
              <pre className="bid-payload">
                {JSON.stringify(project.draft.analysis, null, 2)}
              </pre>
            </details>
          )}
          <label htmlFor="bid-payload-json">Payload bid (JSON)</label>
          <textarea
            id="bid-payload-json"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setReviewed(false);
              setError("");
            }}
            disabled={saving}
            spellCheck={false}
            maxLength={50000}
            aria-invalid={!!syntaxError}
            aria-describedby="bid-json-validation"
            className="bid-editor-textarea"
          />
          <p id="bid-json-validation" className="field-help" role="status">
            {syntaxError ||
              "Sintaks JSON valid. Struktur, estimasi, dan kelengkapan field akan diperiksa backend saat disimpan."}
          </p>
          <p className="field-help">
            proposed_amount harus 0. estimated_days harus sama pada kedua field
            dan sesuai sisa deadline. Bid yang sudah terkirim atau belum pasti
            tidak dapat diedit.
          </p>
          <label className="bid-review-check">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
              disabled={saving}
            />
            <span>
              Saya sudah memeriksa lampiran, batasan, dan isi payload ini.
            </span>
          </label>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Batal
          </Button>
          <Button
            disabled={saving || !!syntaxError || !reviewed}
            onClick={() => void save()}
          >
            {saving ? "Memvalidasi dan menyimpan…" : "Validasi & simpan draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
