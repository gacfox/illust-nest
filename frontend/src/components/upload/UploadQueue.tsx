import { useState } from "react";
import type { DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  FileImage,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useUploadText } from "@/components/upload/i18n";
import type { UploadItem } from "@/hooks/useUploadQueue";
import { cn } from "@/lib/utils";

const acceptedFormats =
  "image/png,image/apng,image/jpeg,image/gif,image/webp,image/bmp,image/tiff,image/avif,.psd,.ai,.heic,.heif,.apng";

type UploadQueueProps = {
  items: UploadItem[];
  isNew: boolean;
  disabled?: boolean;
  hashingCount: number;
  onAddFiles: (files: FileList | File[] | null) => number;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onEditMetadata: (id: string) => void;
  onRetryHash: (id: string) => void;
};

export function UploadQueue({
  items,
  isNew,
  disabled = false,
  hashingCount,
  onAddFiles,
  onRemove,
  onMove,
  onEditMetadata,
  onRetryHash,
}: UploadQueueProps) {
  const { t } = useTranslation();
  const uploadText = useUploadText();
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | File[] | null) => {
    if (disabled) return;
    const rejectedCount = onAddFiles(files);
    if (rejectedCount > 0) {
      toast.error(
        t("works.fields.unsupportedFiles", { count: rejectedCount }),
      );
    }
  };

  const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  };

  const uploadHint =
    items.length === 0
      ? isNew
        ? t("works.fields.uploadHint")
        : t("works.fields.uploadHintEdit")
      : t("works.fields.uploadHintMore");

  return (
    <div className="space-y-3">
      <label
        htmlFor="workspace-image-upload"
        className={cn(
          "flex min-h-28 cursor-pointer items-center justify-center gap-3 rounded-md border border-dashed px-4 py-5 text-center transition-colors",
          isDragging
            ? "border-primary bg-primary/10"
            : "border-border hover:border-primary/60 hover:bg-accent/30",
          disabled && "cursor-not-allowed opacity-60",
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          id="workspace-image-upload"
          type="file"
          multiple
          accept={acceptedFormats}
          className="sr-only"
          disabled={disabled}
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <UploadCloud className="h-6 w-6 shrink-0 text-muted-foreground" />
        <div>
          <p className="text-sm font-medium text-foreground">
            {isDragging ? t("works.fields.dropToUpload") : uploadHint}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("works.fields.supportedFormats")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("settings.imageMagickHelp")}
          </p>
        </div>
      </label>

      {hashingCount > 0 && (
        <div
          className="flex items-center gap-2 text-xs text-muted-foreground"
          role="status"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {uploadText("hashing", { count: hashingCount })}
        </div>
      )}

      {items.length > 0 && (
        <section aria-label={t("works.fields.pendingImages")}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              {t("works.fields.pendingImages")}
            </h2>
            <span className="text-xs text-muted-foreground">{items.length}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {items.map((item, index) => (
              <article
                key={item.id}
                className="min-w-0 overflow-hidden rounded-md border border-border bg-background"
              >
                {item.requiresTranscode ? (
                  <div className="flex aspect-square flex-col items-center justify-center gap-2 bg-muted p-3 text-center text-muted-foreground">
                    <FileImage className="h-7 w-7" />
                    <span className="text-xs">
                      {t("works.fields.transcodePending")}
                    </span>
                  </div>
                ) : (
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    loading="lazy"
                    className="aspect-square w-full bg-muted object-cover"
                  />
                )}
                <div className="space-y-2 p-2">
                  <p
                    className="truncate text-xs font-medium text-foreground"
                    title={item.file.name}
                  >
                    {item.file.name}
                  </p>
                  {item.hashStatus === "ready" ? (
                    <p
                      className="truncate font-mono text-[10px] text-muted-foreground"
                      title={`SHA-256: ${item.imageHash}`}
                    >
                      SHA-256 {item.imageHash.slice(0, 12)}…
                    </p>
                  ) : item.hashStatus === "error" ? (
                    <div className="flex items-center justify-between gap-1 text-[11px] text-destructive">
                      <span>{uploadText("hashFailed")}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={disabled}
                        onClick={() => onRetryHash(item.id)}
                      >
                        <RotateCcw />
                        <span className="sr-only">
                          {uploadText("retryHash")}
                        </span>
                      </Button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      {uploadText("hashing", { count: 1 })}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-1 border-t border-border pt-1">
                    <div className="flex items-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={disabled || index === 0}
                        onClick={() => onMove(item.id, -1)}
                        aria-label={t("works.fields.moveUp")}
                        title={t("works.fields.moveUp")}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={disabled || index === items.length - 1}
                        onClick={() => onMove(item.id, 1)}
                        aria-label={t("works.fields.moveDown")}
                        title={t("works.fields.moveDown")}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant={item.aiMetadata ? "secondary" : "ghost"}
                        size="icon-xs"
                        disabled={disabled}
                        onClick={() => onEditMetadata(item.id)}
                        aria-label={t("aiMetadata.editTitle")}
                        title={t("aiMetadata.editTitle")}
                      >
                        <Sparkles />
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={disabled}
                      onClick={() => onRemove(item.id)}
                      aria-label={t("common.delete")}
                      title={t("common.delete")}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
