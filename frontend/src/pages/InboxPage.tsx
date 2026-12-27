import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  History,
  Inbox,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";

import {
  ConsumedWorkList,
  FailedItemList,
  ReadyItemGrid,
} from "@/components/imports/InboxItems";
import { ImportBatchRecords } from "@/components/imports/ImportBatchRecords";
import { useImportText } from "@/components/imports/i18n";
import { getImportErrorMessage, isBatchProcessing } from "@/components/imports/utils";
import { useWorkspace } from "@/components/workspace/useWorkspace";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { importService } from "@/services/import";
import type { ImportBatch, ImportItem, ImportSummary } from "@/types/import";

const emptySummary: ImportSummary = {
  ready_count: 0,
  failed_count: 0,
  processing_count: 0,
};

type InboxTab = "ready" | "failed" | "history";

type DeleteTarget =
  | { kind: "item"; item: ImportItem }
  | { kind: "items"; items: ImportItem[] }
  | { kind: "batch"; batch: ImportBatch };

function EmptyState({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
      <span className="text-muted-foreground/60">{icon}</span>
      <p>{children}</p>
    </div>
  );
}

export function InboxPage() {
  const { t } = useTranslation();
  const text = useImportText();
  const navigate = useNavigate();
  const location = useLocation();
  const { openWork } = useWorkspace();
  const [items, setItems] = useState<ImportItem[]>([]);
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [summary, setSummary] = useState<ImportSummary>(emptySummary);
  const [activeTab, setActiveTab] = useState<InboxTab>("ready");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const requestSequence = useRef(0);

  const readyItems = useMemo(
    () => items.filter((item) => item.status === "ready" && !item.consumed_work_id),
    [items],
  );
  const failedItems = useMemo(
    () => items.filter((item) => item.status === "failed"),
    [items],
  );
  const consumedItems = useMemo(
    () =>
      items.filter(
        (item) => item.status === "consumed" || Boolean(item.consumed_work_id),
      ),
    [items],
  );
  const selectedItems = useMemo(
    () => readyItems.filter((item) => selectedIds.has(item.id)),
    [readyItems, selectedIds],
  );
  const hasProcessing =
    summary.processing_count > 0 || batches.some(isBatchProcessing);

  const loadInbox = useCallback(
    async (manual = false) => {
      const sequence = ++requestSequence.current;
      if (manual) setRefreshing(true);
      try {
        const [listResponse, summaryResponse] = await Promise.all([
          importService.list(),
          importService.summary(),
        ]);
        if (sequence !== requestSequence.current) return;
        if (listResponse.data.code !== 0) {
          throw new Error(listResponse.data.message || text("loadFailed"));
        }
        if (summaryResponse.data.code !== 0) {
          throw new Error(summaryResponse.data.message || text("loadFailed"));
        }
        const nextItems = listResponse.data.data.items ?? [];
        const nextBatches = listResponse.data.data.batches ?? [];
        const nextSummary = summaryResponse.data.data ?? emptySummary;
        setItems(nextItems);
        setBatches(nextBatches);
        setSummary(nextSummary);
        setLoadError("");
        const availableReadyIds = new Set(
          nextItems
            .filter((item) => item.status === "ready" && !item.consumed_work_id)
            .map((item) => item.id),
        );
        setSelectedIds((current) => {
          const next = new Set(
            Array.from(current).filter((id) => availableReadyIds.has(id)),
          );
          return next.size === current.size ? current : next;
        });
      } catch (requestError) {
        if (sequence !== requestSequence.current) return;
        const message = getImportErrorMessage(requestError, text("loadFailed"));
        setLoadError(message);
        if (manual) toast.error(message);
      } finally {
        if (sequence === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [text],
  );

  useEffect(() => {
    void loadInbox();
    return () => {
      requestSequence.current += 1;
    };
  }, [loadInbox]);

  useEffect(() => {
    if (!hasProcessing) return;
    const timer = window.setInterval(() => void loadInbox(), 2000);
    return () => window.clearInterval(timer);
  }, [hasProcessing, loadInbox]);

  useEffect(() => {
    const requestedTab = new URLSearchParams(location.search).get("tab");
    const nextTab: InboxTab =
      requestedTab === "failed"
        ? "failed"
        : requestedTab === "batches" || requestedTab === "history"
          ? "history"
          : "ready";
    setActiveTab(nextTab);
    if (nextTab !== "ready") {
      setSelectionMode(false);
      setSelectedIds(new Set());
    }
  }, [location.search]);

  const changeTab = (tab: InboxTab) => {
    setActiveTab(tab);
    if (tab !== "ready") {
      setSelectionMode(false);
      setSelectedIds(new Set());
    }
  };

  const pickItem = (id: number) => {
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedIds(new Set([id]));
      return;
    }
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const createWork = () => {
    if (selectedItems.length === 0) return;
    const ids = selectedItems.map((item) => item.id).join(",");
    navigate(`/works/create?items=${ids}`);
  };

  const retryBatch = async (batchId: number) => {
    if (busyKey) return;
    setBusyKey(`retry-${batchId}`);
    try {
      const response = await importService.retry(batchId);
      if (response.data.code !== 0) {
        throw new Error(response.data.message || text("retryFailedError"));
      }
      toast.success(t("common.success"));
      await loadInbox();
    } catch (requestError) {
      toast.error(getImportErrorMessage(requestError, text("retryFailedError")));
    } finally {
      setBusyKey("");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || busyKey) return;
    const target = deleteTarget;
    setBusyKey("delete");
    try {
      if (target.kind === "batch") {
        const response = await importService.deleteBatch(target.batch.id);
        if (response.data.code !== 0) {
          throw new Error(response.data.message || text("actionFailed"));
        }
      } else {
        const targetItems = target.kind === "item" ? [target.item] : target.items;
        const responses = await Promise.all(
          targetItems.map((item) => importService.deleteItem(item.id)),
        );
        const failedResponse = responses.find((response) => response.data.code !== 0);
        if (failedResponse) {
          throw new Error(failedResponse.data.message || text("actionFailed"));
        }
      }
      setDeleteTarget(null);
      setSelectedIds(new Set());
      toast.success(text("deleteSuccess"));
      await loadInbox();
    } catch (requestError) {
      toast.error(getImportErrorMessage(requestError, text("actionFailed")));
    } finally {
      setBusyKey("");
    }
  };

  const deleteDialogCopy = (() => {
    if (!deleteTarget) return { title: "", description: "" };
    if (deleteTarget.kind === "batch") {
      return {
        title: text("deleteBatchTitle"),
        description: text("deleteBatchDescription", { id: deleteTarget.batch.id }),
      };
    }
    if (deleteTarget.kind === "items") {
      return {
        title: text("deleteItemsTitle"),
        description: text("deleteItemsDescription", {
          count: deleteTarget.items.length,
        }),
      };
    }
    return {
      title: text("deleteItemTitle"),
      description: text("deleteItemDescription", {
        name: deleteTarget.item.original_filename,
      }),
    };
  })();

  const allReadySelected =
    readyItems.length > 0 && selectedItems.length === readyItems.length;
  const busy = busyKey !== "";

  return (
    <div
      className={cn(
        "min-h-full space-y-5 p-4 sm:p-6",
        selectionMode && activeTab === "ready" && "pb-36 sm:pb-6",
      )}
    >
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold sm:text-xl">
            <Inbox className="size-5" />
            {text("inboxTitle")}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {text("inboxDescription")}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadInbox(true)}
            disabled={refreshing || busy}
          >
            <RefreshCw className={refreshing ? "animate-spin" : ""} />
            <span className="hidden sm:inline">{t("common.refresh")}</span>
          </Button>
          <Button type="button" onClick={() => navigate("/imports/new")}>
            <Upload />
            {text("importLink")}
          </Button>
        </div>
      </header>

      {hasProcessing && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm text-muted-foreground"
        >
          <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
          {text("processingSummary", { count: summary.processing_count })}
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{loadError}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadInbox(true)}
            disabled={refreshing}
          >
            {t("workspace.retry")}
          </Button>
        </div>
      )}

      <div className="flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-1 overflow-x-auto" aria-label={text("inboxTitle")}>
          {(
            [
              { id: "ready", label: text("readyTab"), count: readyItems.length, icon: CheckCircle2 },
              { id: "failed", label: text("failedTab"), count: failedItems.length, icon: XCircle },
              { id: "history", label: text("historyTab"), count: batches.length, icon: History },
            ] as const
          ).map(({ id, label, count, icon: Icon }) => (
            <button
              type="button"
              key={id}
              className={cn(
                "flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors sm:flex-none",
                activeTab === id
                  ? "bg-secondary text-secondary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              onClick={() => changeTab(id)}
              aria-pressed={activeTab === id}
            >
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{label}</span>
              <span className="rounded-full bg-background/70 px-1.5 text-xs tabular-nums">
                {count}
              </span>
            </button>
          ))}
        </div>

        {activeTab === "ready" && readyItems.length > 0 && (
          <div className="flex items-center justify-end gap-2">
            {selectionMode ? (
              <>
                <span className="mr-auto text-xs text-muted-foreground sm:hidden">
                  {t("common.selected", { count: selectedItems.length })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="hidden sm:inline-flex"
                  disabled={busy}
                  onClick={() => {
                    setSelectedIds(
                      allReadySelected
                        ? new Set()
                        : new Set(readyItems.map((item) => item.id)),
                    );
                  }}
                >
                  {allReadySelected ? t("common.clearSelection") : t("common.selectAll")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="hidden sm:inline-flex"
                  disabled={selectedItems.length === 0 || busy}
                  onClick={createWork}
                >
                  <FilePlus2 />
                  {text("createWork")}
                  {selectedItems.length > 0 ? ` (${selectedItems.length})` : ""}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="hidden text-destructive sm:inline-flex"
                  disabled={selectedItems.length === 0 || busy}
                  onClick={() => setDeleteTarget({ kind: "items", items: selectedItems })}
                >
                  <Trash2 />
                  {t("common.delete")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectionMode(false);
                    setSelectedIds(new Set());
                  }}
                >
                  {text("exitSelect")}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectionMode(true)}
              >
                <Plus />
                {text("selectMode")}
              </Button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex min-h-56 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          {t("app.loading")}
        </div>
      ) : activeTab === "ready" ? (
        readyItems.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-9" />}>
            {text("emptyReady")}
          </EmptyState>
        ) : (
          <ReadyItemGrid
            items={readyItems}
            selectionMode={selectionMode}
            selectedIds={selectedIds}
            busy={busy}
            onPick={pickItem}
            onDelete={(item) => setDeleteTarget({ kind: "item", item })}
          />
        )
      ) : activeTab === "failed" ? (
        failedItems.length === 0 ? (
          <EmptyState icon={<XCircle className="size-9" />}>
            {text("emptyFailed")}
          </EmptyState>
        ) : (
          <FailedItemList
            items={failedItems}
            batches={batches}
            busyKey={busyKey}
            onRetry={(batchId) => void retryBatch(batchId)}
            onDelete={(item) => setDeleteTarget({ kind: "item", item })}
          />
        )
      ) : batches.length === 0 && consumedItems.length === 0 ? (
        <EmptyState icon={<History className="size-9" />}>
          {text("emptyHistory")}
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {batches.length > 0 && (
            <ImportBatchRecords
              batches={batches}
              busyKey={busyKey}
              onRetry={(batchId) => void retryBatch(batchId)}
              onDelete={(batch) => setDeleteTarget({ kind: "batch", batch })}
            />
          )}
          <ConsumedWorkList items={consumedItems} onOpenWork={openWork} />
        </div>
      )}

      {selectionMode && activeTab === "ready" && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur sm:hidden">
          <div className="mx-auto flex max-w-lg items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                setSelectedIds(
                  allReadySelected
                    ? new Set()
                    : new Set(readyItems.map((item) => item.id)),
                );
              }}
            >
              {allReadySelected ? t("common.clearSelection") : t("common.selectAll")}
            </Button>
            <Button
              type="button"
              size="sm"
              className="min-w-0 flex-1"
              disabled={selectedItems.length === 0 || busy}
              onClick={createWork}
            >
              <FilePlus2 />
              <span className="truncate">{text("createWork")}</span>
              {selectedItems.length > 0 ? ` (${selectedItems.length})` : ""}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="text-destructive"
              disabled={selectedItems.length === 0 || busy}
              onClick={() => setDeleteTarget({ kind: "items", items: selectedItems })}
              aria-label={t("common.delete")}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      )}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteDialogCopy.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteDialogCopy.description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {busyKey === "delete" && <Loader2 className="animate-spin" />}
              {busyKey === "delete" ? t("common.deleting") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
