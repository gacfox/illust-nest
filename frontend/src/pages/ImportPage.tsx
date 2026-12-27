import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Images,
  Loader2,
  RotateCcw,
  Upload,
} from "lucide-react";

import { ImportFilePicker } from "@/components/imports/ImportFilePicker";
import { useImportText } from "@/components/imports/i18n";
import {
  formatFileSize,
  getImportErrorMessage,
  isBatchProcessing,
} from "@/components/imports/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { importService, uploadImports } from "@/services/import";
import type { ImportBatch } from "@/types/import";

const imageExtensions = new Set([
  "png",
  "apng",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "tif",
  "tiff",
  "psd",
  "ai",
  "heic",
  "heif",
  "avif",
]);

function isZip(file: File): boolean {
  return file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip";
}

function isImage(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return imageExtensions.has(extension);
}

function batchStatusText(
  batch: ImportBatch,
  text: ReturnType<typeof useImportText>,
): string {
  switch (batch.status) {
    case "queued":
      return text("statusQueued");
    case "processing":
      return text("statusProcessing");
    case "completed":
      return text("statusCompleted");
    case "partial":
      return text("statusPartial");
    case "failed":
      return text("statusFailed");
  }
}

export function ImportPage() {
  const text = useImportText();
  const navigate = useNavigate();
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ loaded: 0, total: 0 });
  const [batch, setBatch] = useState<ImportBatch | null>(null);
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const uploadingRef = useRef(false);

  const activeBatchId = batch?.id;
  useEffect(() => {
    if (activeBatchId === undefined) return;
    const batchId = activeBatchId;
    let disposed = false;
    const timer = window.setInterval(() => void refreshBatch(), 2000);

    async function refreshBatch() {
      try {
        const response = await importService.getBatch(batchId);
        if (disposed) return;
        if (response.data.code !== 0) {
          throw new Error(response.data.message || text("pollFailed"));
        }
        setBatch(response.data.data);
        setPollError("");
        if (!isBatchProcessing(response.data.data)) {
          window.clearInterval(timer);
        }
      } catch (requestError) {
        if (!disposed) {
          setPollError(getImportErrorMessage(requestError, text("pollFailed")));
        }
      }
    }

    void refreshBatch();
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [activeBatchId, text]);

  const addFiles = (incoming: File[]) => {
    if (incoming.length === 0 || uploading || batch) return;
    const supported = incoming.filter((file) => isZip(file) || isImage(file));
    const hasZip = supported.some(isZip);

    if (hasZip) {
      if (supported.length !== 1 || incoming.length !== 1 || files.length > 0) {
        setError(text("zipOnly"));
        return;
      }
      setFiles([supported[0]]);
      setError("");
      return;
    }

    if (files.some(isZip)) {
      setError(text("zipOnly"));
      return;
    }

    const existing = new Set(
      files.map((file) => `${file.name}:${file.size}:${file.lastModified}`),
    );
    const additions = supported.filter(
      (file) => !existing.has(`${file.name}:${file.size}:${file.lastModified}`),
    );
    setFiles((current) => [...current, ...additions]);
    setError(supported.length === incoming.length ? "" : text("invalidFiles"));
  };

  const startUpload = async () => {
    if (uploadingRef.current || files.length === 0 || batch) return;
    uploadingRef.current = true;
    setUploading(true);
    setError("");
    setPollError("");
    setProgress({ loaded: 0, total: 0 });
    try {
      const result = await uploadImports(files, (loaded, total) => {
        setProgress({ loaded, total });
      });
      setBatch(result);
    } catch (requestError) {
      setError(getImportErrorMessage(requestError, text("uploadFailed")));
    } finally {
      uploadingRef.current = false;
      setUploading(false);
    }
  };

  const resetImport = () => {
    if (uploadingRef.current) return;
    setFiles([]);
    setBatch(null);
    setProgress({ loaded: 0, total: 0 });
    setError("");
    setPollError("");
  };

  const progressPercent =
    progress.total > 0
      ? Math.min(100, Math.round((progress.loaded / progress.total) * 100))
      : 0;

  return (
    <div className="min-h-full p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="border-b border-border pb-5">
          <h1 className="text-lg font-semibold sm:text-xl">{text("importTitle")}</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {text("importDescription")}
          </p>
        </header>

        <ImportFilePicker
          files={files}
          disabled={uploading || batch !== null}
          onAdd={addFiles}
          onRemove={(index) => {
            setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
            setError("");
          }}
        />

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {(uploading || progress.loaded > 0) && !batch && (
          <section className="space-y-2" aria-live="polite">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">{text("uploading")}</span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {progress.total > 0
                  ? `${progressPercent}% · ${formatFileSize(progress.loaded)} / ${formatFileSize(progress.total)}`
                  : formatFileSize(progress.loaded)}
              </span>
            </div>
            <progress
              className="h-2 w-full accent-primary"
              max={Math.max(progress.total, 1)}
              value={progress.loaded}
              aria-label={text("uploading")}
            />
          </section>
        )}

        {!batch ? (
          <div className="flex justify-end">
            <Button
              type="button"
              size="lg"
              disabled={files.length === 0 || uploading}
              onClick={() => void startUpload()}
            >
              {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
              {uploading ? text("uploading") : text("startImport")}
            </Button>
          </div>
        ) : (
          <section
            className="space-y-5 rounded-lg border border-border bg-card p-4 sm:p-5"
            aria-live="polite"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {isBatchProcessing(batch) ? (
                  <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-primary" />
                ) : batch.failed_count > 0 ? (
                  <AlertCircle className="mt-0.5 size-5 shrink-0 text-destructive" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-600" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{text("batchId", { id: batch.id })}</h2>
                    <Badge variant={batch.failed_count > 0 ? "destructive" : "secondary"}>
                      {batchStatusText(batch, text)}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                    {text("backgroundProcessing")}
                  </p>
                </div>
              </div>
              <Images className="hidden size-8 text-muted-foreground/40 sm:block" />
            </div>

            <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border py-3 text-center">
              <div>
                <div className="text-xl font-semibold tabular-nums">{batch.total_count}</div>
                <div className="mt-1 text-xs text-muted-foreground">{text("totalCount")}</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums text-green-600">
                  {batch.ready_count}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{text("readyCount")}</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums text-destructive">
                  {batch.failed_count}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{text("failedCount")}</div>
              </div>
            </div>

            {pollError && (
              <p role="status" className="text-xs text-destructive">
                {pollError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={resetImport}>
                <RotateCcw />
                {text("importAnother")}
              </Button>
              <Button type="button" onClick={() => navigate("/inbox")}>
                {text("viewInbox")}
                <ArrowRight />
              </Button>
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
