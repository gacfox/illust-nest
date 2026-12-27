import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  Check,
  FileWarning,
  Loader2,
  RotateCcw,
  Trash2,
} from "lucide-react";

import { AuthImage } from "@/components/AuthImage";
import { useImportText } from "@/components/imports/i18n";
import { formatFileSize } from "@/components/imports/utils";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ImportBatch, ImportItem } from "@/types/import";

function itemImagePath(item: ImportItem): string {
  return item.thumbnail_path || item.storage_path;
}

type ReadyItemGridProps = {
  items: ImportItem[];
  selectionMode: boolean;
  selectedIds: Set<number>;
  busy: boolean;
  onPick: (id: number) => void;
  onDelete: (item: ImportItem) => void;
};

export function ReadyItemGrid({
  items,
  selectionMode,
  selectedIds,
  busy,
  onPick,
  onDelete,
}: ReadyItemGridProps) {
  const { t } = useTranslation();

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {items.map((item) => {
        const selected = selectedIds.has(item.id);
        return (
          <article
            key={item.id}
            className={cn(
              "group min-w-0 overflow-hidden rounded-lg border bg-card transition-colors",
              selected ? "border-primary ring-2 ring-primary/20" : "border-border",
            )}
          >
            <button
              type="button"
              className="relative block aspect-square w-full overflow-hidden bg-muted text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              onClick={() => onPick(item.id)}
              aria-pressed={selected}
              aria-label={`${t("common.selected", { count: selected ? 1 : 0 })}: ${item.original_filename}`}
              disabled={busy}
            >
              <AuthImage
                path={itemImagePath(item)}
                alt={item.original_filename}
                className="size-full object-cover transition-transform group-hover:scale-[1.02]"
                lazy
              />
              {selectionMode && (
                <span
                  className={cn(
                    "absolute left-2 top-2 flex size-6 items-center justify-center rounded-full border bg-background/90 shadow-sm",
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border text-transparent",
                  )}
                  aria-hidden="true"
                >
                  <Check className="size-4" />
                </span>
              )}
            </button>
            <div className="p-2.5">
              <p
                className="truncate text-xs font-medium sm:text-sm"
                title={item.original_filename}
              >
                {item.original_filename}
              </p>
              <p className="mt-1 truncate text-[11px] tabular-nums text-muted-foreground">
                {item.width > 0 && item.height > 0
                  ? `${item.width} × ${item.height} · `
                  : ""}
                {formatFileSize(item.file_size)}
              </p>
              <div className="mt-1.5 flex justify-end border-t border-border/70 pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground hover:text-destructive"
                  disabled={busy}
                  onClick={() => onDelete(item)}
                  aria-label={`${t("common.delete")}: ${item.original_filename}`}
                  title={t("common.delete")}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

type FailedItemListProps = {
  items: ImportItem[];
  batches: ImportBatch[];
  busyKey: string;
  onRetry: (batchId: number) => void;
  onDelete: (item: ImportItem) => void;
};

export function FailedItemList({
  items,
  batches,
  busyKey,
  onRetry,
  onDelete,
}: FailedItemListProps) {
  const { t } = useTranslation();
  const text = useImportText();
  const batchErrors = new Map(batches.map((batch) => [batch.id, batch.error]));

  return (
    <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
      {items.map((item) => {
        const retrying = busyKey === `retry-${item.batch_id}`;
        const busy = busyKey !== "";
        return (
          <article
            key={item.id}
            className="min-w-0 rounded-lg border border-destructive/30 bg-card p-3 sm:p-4"
          >
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                <FileWarning className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium">{item.original_filename}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {text("batchId", { id: item.batch_id })} · {formatFileSize(item.file_size)}
                </p>
              </div>
            </div>
            <div className="mt-3 rounded-md bg-destructive/5 px-3 py-2.5 text-sm">
              <span className="font-medium text-destructive">{text("failureReason")}: </span>
              <span className="break-words text-foreground">
                {item.error || batchErrors.get(item.batch_id) || text("unknownError")}
              </span>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => onDelete(item)}
              >
                <Trash2 />
                {t("common.delete")}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => onRetry(item.batch_id)}
              >
                {retrying ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                {t("workspace.retry")}
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

type ConsumedWorkListProps = {
  items: ImportItem[];
  onOpenWork: (id: number) => void;
};

export function ConsumedWorkList({ items, onOpenWork }: ConsumedWorkListProps) {
  const text = useImportText();
  if (items.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">{text("consumedTitle")}</h2>
      <div className="divide-y divide-border rounded-lg border border-border">
        {items.map((item) => (
          <button
            type="button"
            key={item.id}
            className="flex w-full min-w-0 items-center gap-3 p-3 text-left transition-colors hover:bg-accent/40"
            onClick={() => {
              if (item.consumed_work_id) onOpenWork(item.consumed_work_id);
            }}
          >
            <AuthImage
              path={itemImagePath(item)}
              alt={item.original_filename}
              className="size-12 shrink-0 rounded-md bg-muted object-cover"
              lazy
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {item.original_filename}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {text("batchId", { id: item.batch_id })}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs text-primary">
              {text("viewWork")}
              <ArrowUpRight className="size-3.5" />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
