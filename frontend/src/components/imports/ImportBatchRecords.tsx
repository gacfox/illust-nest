import { useTranslation } from "react-i18next";
import {
  FileArchive,
  Images,
  Loader2,
  RotateCcw,
  Trash2,
} from "lucide-react";

import { useImportText } from "@/components/imports/i18n";
import type { ImportTextKey } from "@/components/imports/i18n";
import { isBatchProcessing } from "@/components/imports/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ImportBatch } from "@/types/import";

const statusKeys: Record<ImportBatch["status"], ImportTextKey> = {
  queued: "statusQueued",
  processing: "statusProcessing",
  completed: "statusCompleted",
  partial: "statusPartial",
  failed: "statusFailed",
};

type ImportBatchRecordsProps = {
  batches: ImportBatch[];
  busyKey: string;
  onRetry: (batchId: number) => void;
  onDelete: (batch: ImportBatch) => void;
};

export function ImportBatchRecords({
  batches,
  busyKey,
  onRetry,
  onDelete,
}: ImportBatchRecordsProps) {
  const { t, i18n } = useTranslation();
  const text = useImportText();

  return (
    <section className="space-y-3">
      <div className="divide-y divide-border rounded-lg border border-border">
        {batches.map((batch) => {
          const processing = isBatchProcessing(batch);
          const retrying = busyKey === `retry-${batch.id}`;
          const busy = busyKey !== "";
          return (
            <article key={batch.id} className="p-3 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <span className="hidden size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground sm:flex">
                  {batch.kind === "zip" ? (
                    <FileArchive className="size-5" />
                  ) : (
                    <Images className="size-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{text("batchId", { id: batch.id })}</h3>
                    <Badge
                      variant={
                        batch.status === "failed" || batch.status === "partial"
                          ? "destructive"
                          : "secondary"
                      }
                    >
                      {processing && <Loader2 className="animate-spin" />}
                      {text(statusKeys[batch.status])}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {text(batch.kind === "zip" ? "batchKindZip" : "batchKindImages")}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground" title={batch.original_filename}>
                    {batch.original_filename || text("batchKindImages")}
                  </p>
                  <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
                    {text("totalCount")} {batch.total_count} · {text("readyCount")} {batch.ready_count} · {text("failedCount")} {batch.failed_count}
                    <span className="ml-2">
                      {new Date(batch.created_at).toLocaleString(i18n.language)}
                    </span>
                  </p>
                  {batch.error && (
                    <p className="mt-2 break-words text-xs text-destructive">
                      {text("failureReason")}: {batch.error}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 justify-end gap-2">
                  {(batch.failed_count > 0 || batch.status === "failed" || batch.status === "partial") && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => onRetry(batch.id)}
                    >
                      {retrying ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                      {t("workspace.retry")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive"
                    disabled={busy}
                    onClick={() => onDelete(batch)}
                    aria-label={`${t("common.delete")}: ${text("batchId", { id: batch.id })}`}
                  >
                    <Trash2 />
                    {t("common.delete")}
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
