import { useId, useState } from "react";
import type { DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { FileArchive, FileImage, Trash2, UploadCloud } from "lucide-react";

import { useImportText } from "@/components/imports/i18n";
import { formatFileSize } from "@/components/imports/utils";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const acceptedFormats =
  "image/*,.zip,application/zip,.psd,.ai,.heic,.heif,.apng,.avif,.tif,.tiff";

type ImportFilePickerProps = {
  files: File[];
  disabled: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
};

export function ImportFilePicker({
  files,
  disabled,
  onAdd,
  onRemove,
}: ImportFilePickerProps) {
  const { t } = useTranslation();
  const text = useImportText();
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  const handleDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!disabled) setDragging(true);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    if (!disabled) onAdd(Array.from(event.dataTransfer.files));
  };

  return (
    <div className="space-y-4">
      <label
        htmlFor={inputId}
        className={cn(
          "flex min-h-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-5 py-8 text-center transition-colors sm:min-h-52",
          dragging
            ? "border-primary bg-primary/10"
            : "border-border hover:border-primary/60 hover:bg-accent/30",
          disabled && "cursor-not-allowed opacity-60",
        )}
        onDragOver={handleDragOver}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragging(false);
        }}
        onDrop={handleDrop}
      >
        <input
          id={inputId}
          type="file"
          multiple
          accept={acceptedFormats}
          className="sr-only"
          disabled={disabled}
          onChange={(event) => {
            onAdd(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <UploadCloud className="size-6" />
        </span>
        <div>
          <p className="text-sm font-medium sm:text-base">
            {dragging ? text("dropActive") : text("dropHint")}
          </p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {text("supportedFiles")}
          </p>
        </div>
      </label>

      {files.length > 0 && (
        <section aria-label={text("selectedFiles")}>
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">{text("selectedFiles")}</h2>
            <span className="text-xs text-muted-foreground">{files.length}</span>
          </div>
          <div className="divide-y divide-border rounded-md border border-border">
            {files.map((file, index) => {
              const isZip =
                file.name.toLowerCase().endsWith(".zip") ||
                file.type === "application/zip";
              return (
                <div
                  key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                  className="flex min-w-0 items-center gap-3 px-3 py-2.5"
                >
                  {isZip ? (
                    <FileArchive className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <FileImage className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm" title={file.name}>
                    {file.name}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatFileSize(file.size)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                    disabled={disabled}
                    onClick={() => onRemove(index)}
                    aria-label={`${t("common.delete")}: ${file.name}`}
                    title={t("common.delete")}
                  >
                    <Trash2 />
                  </Button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
