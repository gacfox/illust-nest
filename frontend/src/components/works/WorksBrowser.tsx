import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FolderPlus,
  Globe,
  Grid2X2,
  List,
  ListChecks,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Rows2,
  Rows3,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { WorkCard } from "@/components/WorkCard";
import { AddToCollectionDialog } from "@/components/works/AddToCollectionDialog";
import { WorksFilters } from "@/components/works/WorksFilters";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useWorksQuery } from "@/hooks/useWorksQuery";
import { cn } from "@/lib/utils";
import { collectionService, tagService, workService } from "@/services";
import { useWorkspaceStore } from "@/stores";
import type { Tag, Work } from "@/types/api";

interface WorksBrowserProps {
  publicMode?: boolean;
  onPreview: (work: Work) => void;
  onEdit?: (work: Work) => void;
  onCreate?: () => void;
  onWorksDeleted?: (ids: number[]) => void;
}

type BatchOperation = "delete" | "public" | "private" | "collection" | null;

export function WorksBrowser({
  publicMode = false,
  onPreview,
  onEdit,
  onCreate,
  onWorksDeleted,
}: WorksBrowserProps) {
  const { t } = useTranslation();
  const density = useWorkspaceStore((state) => state.density);
  const viewMode = useWorkspaceStore((state) => state.viewMode);
  const setDensity = useWorkspaceStore((state) => state.setDensity);
  const setViewMode = useWorkspaceStore((state) => state.setViewMode);
  const setBrowserStatus = useWorkspaceStore((state) => state.setBrowserStatus);
  const clearBrowserStatus = useWorkspaceStore((state) => state.clearBrowserStatus);
  const browserOwner = useId();
  const {
    works,
    total,
    loading,
    loadingMore,
    hasMore,
    hasError,
    query,
    queryKey,
    updateQuery,
    resetQuery,
    loadMore,
    refresh,
  } = useWorksQuery(publicMode);

  const [tags, setTags] = useState<Tag[]>([]);
  const [keyword, setKeyword] = useState(query.keyword);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Work | null>(null);
  const [deletingSingle, setDeletingSingle] = useState(false);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [batchOperation, setBatchOperation] = useState<BatchOperation>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const management = !publicMode;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allLoadedSelected =
    works.length > 0 && selectedIds.length === works.length;
  const activeFilterCount =
    query.includedTagIds.length +
    query.excludedTagIds.length +
    (query.ratingMin !== 0 || query.ratingMax !== 5 ? 1 : 0) +
    (!publicMode && query.isPublic !== "all" ? 1 : 0);

  useEffect(() => {
    if (publicMode) return;
    setBrowserStatus({
      owner: browserOwner,
      loaded: works.length,
      total,
      selected: selectionMode ? selectedIds.length : null,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
      loadingMore,
    });
    return () => clearBrowserStatus(browserOwner);
  }, [
    publicMode,
    browserOwner,
    works.length,
    total,
    selectionMode,
    selectedIds.length,
    query.sortBy,
    query.sortOrder,
    loadingMore,
    setBrowserStatus,
    clearBrowserStatus,
  ]);

  useEffect(() => {
    setKeyword(query.keyword);
  }, [query.keyword, queryKey]);

  useEffect(() => {
    if (loading) setSelectedIds([]);
  }, [loading]);

  useEffect(() => {
    let active = true;
    const request = publicMode ? tagService.listPublic() : tagService.list();
    request
      .then((response) => {
        if (!active || response.data.code !== 0) return;
        const data = response.data.data as Tag[] | { items?: Tag[] };
        setTags(Array.isArray(data) ? data : (data.items ?? []));
      })
      .catch((error) => {
        console.error("Failed to load tags", error);
      });
    return () => {
      active = false;
    };
  }, [publicMode]);

  useEffect(() => {
    setTags((current) => {
      const byId = new Map(current.map((tag) => [tag.id, tag]));
      for (const work of works) {
        for (const tag of work.tags ?? []) {
          if (!byId.has(tag.id)) byId.set(tag.id, tag);
        }
      }
      return byId.size === current.length ? current : Array.from(byId.values());
    });
  }, [works]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "240px 0px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const toggleSelected = (id: number) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  };

  const handleSingleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeletingSingle(true);
    try {
      const response = await workService.delete(id);
      if (response.data.code !== 0) {
        toast.error(response.data.message || t("works.deleteFailed"));
        return;
      }
      toast.success(t("works.deleteSuccess"));
      setDeleteTarget(null);
      setSelectedIds((current) => current.filter((item) => item !== id));
      onWorksDeleted?.([id]);
      refresh();
    } catch (error) {
      console.error("Failed to delete work", error);
      toast.error(t("works.deleteFailed"));
    } finally {
      setDeletingSingle(false);
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.length === 0) return;
    setBatchOperation("delete");
    try {
      const response = await workService.batchDelete(selectedIds);
      if (response.data.code !== 0) {
        toast.error(response.data.message || t("works.deleteFailed"));
        return;
      }
      toast.success(t("works.deleteSuccess"));
      onWorksDeleted?.(selectedIds);
      setSelectedIds([]);
      setBatchDeleteOpen(false);
      refresh();
    } catch (error) {
      console.error("Failed to delete works", error);
      toast.error(t("works.deleteFailed"));
    } finally {
      setBatchOperation(null);
    }
  };

  const handleBatchPublic = async (isPublic: boolean) => {
    if (selectedIds.length === 0) return;
    setBatchOperation(isPublic ? "public" : "private");
    try {
      const response = await workService.batchUpdatePublic(
        selectedIds,
        isPublic,
      );
      if (response.data.code !== 0) {
        toast.error(response.data.message || t("works.saveFailed"));
        return;
      }
      toast.success(t("works.saveSuccess"));
      setSelectedIds([]);
      refresh();
    } catch (error) {
      console.error("Failed to update works", error);
      toast.error(t("works.saveFailed"));
    } finally {
      setBatchOperation(null);
    }
  };

  const handleAddToCollection = async (collectionId: number) => {
    if (selectedIds.length === 0) return;
    setBatchOperation("collection");
    try {
      const response = await collectionService.addWorks(collectionId, {
        work_ids: selectedIds,
      });
      if (response.data.code !== 0) {
        toast.error(response.data.message || t("common.failed"));
        return;
      }
      toast.success(t("common.success"));
      setCollectionOpen(false);
      setSelectedIds([]);
    } catch (error) {
      console.error("Failed to add works to collection", error);
      toast.error(t("common.failed"));
    } finally {
      setBatchOperation(null);
    }
  };

  const renderActions = (work: Work) => (
    <div
      className={cn(
        "flex items-center gap-1",
        viewMode === "grid" &&
          "opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100",
      )}
    >
      {onEdit && (
        <Button
          type="button"
          variant="secondary"
          size="icon-sm"
          className="h-7 w-7 bg-background/90"
          onClick={() => onEdit(work)}
          aria-label={t("ariaLabels.editWork")}
          title={t("common.edit")}
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      )}
      <Button
        type="button"
        variant="destructive"
        size="icon-sm"
        className="h-7 w-7"
        onClick={() => setDeleteTarget(work)}
        aria-label={t("ariaLabels.deleteWork")}
        title={t("common.delete")}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );

  return (
    <section className={publicMode ? "flex min-h-[calc(100dvh-3rem)] flex-col bg-background text-foreground" : "flex min-h-full flex-col bg-background text-foreground"}>
      <header className="shrink-0 border-b border-border bg-muted/20">
        <div className="flex flex-col gap-3 px-3 py-3 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-center gap-3 xl:w-56">
            <h1 className="truncate text-sm font-semibold tracking-tight">
              {publicMode ? t("publicWorks.title") : t("works.title")}
            </h1>
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {t("preview.workCount", { count: total })}
            </span>
          </div>

          <form
            className="flex min-w-0 flex-1 items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              updateQuery({ keyword: keyword.trim() });
            }}
          >
            <div className="relative min-w-0 flex-1 xl:max-w-xl">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={t("works.searchPlaceholder")}
                className="h-8 border-border/80 bg-background pl-8 pr-8 text-xs shadow-none"
              />
              {keyword && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                  onClick={() => {
                    setKeyword("");
                    updateQuery({ keyword: "" });
                  }}
                  aria-label={t("ariaLabels.clearInput")}
                >
                  <X />
                </Button>
              )}
            </div>
            <Button type="submit" size="sm" variant="secondary">
              <Search />
              <span className="hidden sm:inline">{t("common.search")}</span>
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant={filtersOpen ? "secondary" : "outline"}
              size="sm"
              onClick={() => setFiltersOpen((current) => !current)}
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal />
              {t("works.filter")}
              {activeFilterCount > 0 && (
                <span className="rounded-sm bg-primary px-1.5 font-mono text-[10px] text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            {management && (
              <>
                <Button
                  type="button"
                  variant={selectionMode ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => {
                    setSelectionMode((current) => !current);
                    if (selectionMode) setSelectedIds([]);
                  }}
                >
                  <ListChecks />
                  {t("works.batch")}
                </Button>
                {onCreate && (
                  <Button type="button" size="sm" onClick={onCreate}>
                    <Plus />
                    {t("works.create")}
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex h-9 items-center gap-1 border-t border-border/60 px-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={refresh}
            disabled={loading || loadingMore}
            title={t("common.refresh")}
            aria-label={t("common.refresh")}
          >
            <RefreshCw className={loading ? "animate-spin" : undefined} />
          </Button>
          <div className="mx-1 h-4 w-px bg-border" />
          <Button
            type="button"
            variant={viewMode === "grid" ? "secondary" : "ghost"}
            size="icon-xs"
            onClick={() => setViewMode("grid")}
            title={t("works.workspace.grid")}
            aria-label={t("works.workspace.grid")}
            aria-pressed={viewMode === "grid"}
          >
            <Grid2X2 />
          </Button>
          <Button
            type="button"
            variant={viewMode === "list" ? "secondary" : "ghost"}
            size="icon-xs"
            onClick={() => setViewMode("list")}
            title={t("works.workspace.list")}
            aria-label={t("works.workspace.list")}
            aria-pressed={viewMode === "list"}
          >
            <List />
          </Button>
          <div className="mx-1 h-4 w-px bg-border" />
          <Button
            type="button"
            variant={density === "comfortable" ? "secondary" : "ghost"}
            size="icon-xs"
            onClick={() => setDensity("comfortable")}
            title={t("works.workspace.comfortable")}
            aria-label={t("works.workspace.comfortable")}
            aria-pressed={density === "comfortable"}
          >
            <Rows3 />
          </Button>
          <Button
            type="button"
            variant={density === "compact" ? "secondary" : "ghost"}
            size="icon-xs"
            onClick={() => setDensity("compact")}
            title={t("works.workspace.compact")}
            aria-label={t("works.workspace.compact")}
            aria-pressed={density === "compact"}
          >
            <Rows2 />
          </Button>
        </div>
      </header>

      {management && selectionMode && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-primary/20 bg-primary/5 px-3 py-2">
          <Checkbox
            checked={
              allLoadedSelected
                ? true
                : selectedIds.length > 0
                  ? "indeterminate"
                  : false
            }
            onCheckedChange={(checked) =>
              setSelectedIds(checked ? works.map((work) => work.id) : [])
            }
            disabled={works.length === 0}
            aria-label={t("common.selectAll")}
          />
          <span className="mr-1 text-xs text-muted-foreground">
            {t("common.selected", { count: selectedIds.length })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setSelectedIds(works.map((work) => work.id))}
            disabled={works.length === 0 || allLoadedSelected}
          >
            {t("common.selectAll")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => setSelectedIds([])}
            disabled={selectedIds.length === 0}
          >
            {t("common.clearSelection")}
          </Button>
          <div className="mx-1 hidden h-4 w-px bg-border sm:block" />
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={selectedIds.length === 0 || batchOperation !== null}
            onClick={() => setCollectionOpen(true)}
          >
            <FolderPlus />
            {t("preview.addToCollections")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={selectedIds.length === 0 || batchOperation !== null}
            onClick={() => void handleBatchPublic(true)}
          >
            <Globe />
            {t("works.setPublic")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={selectedIds.length === 0 || batchOperation !== null}
            onClick={() => void handleBatchPublic(false)}
          >
            <Lock />
            {t("works.setPrivate")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="xs"
            disabled={selectedIds.length === 0 || batchOperation !== null}
            onClick={() => setBatchDeleteOpen(true)}
          >
            <Trash2 />
            {t("works.batchDelete")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="ml-auto"
            onClick={() => {
              setSelectionMode(false);
              setSelectedIds([]);
            }}
            aria-label={t("common.close")}
            title={t("common.close")}
          >
            <X />
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {filtersOpen && (
          <WorksFilters
            query={query}
            tags={tags}
            publicMode={publicMode}
            onChange={updateQuery}
            onReset={resetQuery}
          />
        )}

        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
              {t("app.loading")}
            </div>
          ) : hasError && works.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
              <p>
                {publicMode
                  ? t("publicWorks.loadFailed")
                  : t("works.loadFailed")}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={refresh}>
                <RefreshCw />
                {t("common.refresh")}
              </Button>
            </div>
          ) : works.length === 0 ? (
            <div className="flex min-h-64 items-center justify-center text-sm text-muted-foreground">
              {publicMode ? t("publicWorks.noWorks") : t("works.noWorks")}
            </div>
          ) : (
            <div className={cn("p-3", density === "compact" && "p-2")}>
              <div
                className={
                  viewMode === "grid"
                    ? publicMode
                      ? cn(
                          "grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
                          density === "compact"
                            ? "gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5"
                            : "gap-4",
                        )
                      : cn(
                          "grid grid-cols-2",
                          density === "compact"
                            ? "gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-7"
                            : "gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6",
                        )
                    : cn("space-y-2", density === "compact" && "space-y-1")
                }
              >
                {works.map((work) => {
                  const selected = selectedSet.has(work.id);
                  return (
                    <WorkCard
                      key={work.id}
                      work={work}
                      density={density}
                      viewMode={viewMode}
                      selected={selected}
                      showPublicBadge
                      publicAccess={publicMode}
                      onPreview={() => onPreview(work)}
                      topLeftOverlay={
                        management && selectionMode ? (
                          <Checkbox
                            checked={selected}
                            onCheckedChange={() => toggleSelected(work.id)}
                            className="border-white/70 bg-background/90"
                            aria-label={work.title}
                          />
                        ) : undefined
                      }
                      bottomLeftOverlay={
                        management && viewMode === "grid"
                          ? renderActions(work)
                          : undefined
                      }
                      actions={
                        management && viewMode === "list"
                          ? renderActions(work)
                          : undefined
                      }
                    />
                  );
                })}
              </div>

              {hasError && (
                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-destructive">
                  <span>
                    {publicMode
                      ? t("publicWorks.loadFailed")
                      : t("works.loadFailed")}
                  </span>
                  <Button type="button" variant="outline" size="xs" onClick={refresh}>
                    {t("common.refresh")}
                  </Button>
                </div>
              )}
              <div
                ref={loadMoreRef}
                className="flex min-h-10 items-center justify-center py-3 text-xs text-muted-foreground"
              >
                {loadingMore && t("app.loading")}
                {!hasMore && !loadingMore && !hasError && total > 24 && t("app.noMore")}
              </div>
            </div>
          )}
        </div>
      </div>

      {publicMode && (
      <footer className="flex h-7 shrink-0 items-center justify-between border-t border-border bg-muted/25 px-3 font-mono text-[10px] text-muted-foreground">
        <span>
          {t("works.workspace.loaded", { loaded: works.length, total })}
        </span>
        <span>
          {selectionMode && management
            ? t("common.selected", { count: selectedIds.length })
            : publicMode
              ? ""
              : `${query.sortBy}:${query.sortOrder}`}
        </span>
      </footer>
      )}

      {management && (
        <>
          <AddToCollectionDialog
            open={collectionOpen}
            selectedCount={selectedIds.length}
            submitting={batchOperation === "collection"}
            onOpenChange={setCollectionOpen}
            onSubmit={(collectionId) => void handleAddToCollection(collectionId)}
          />

          <AlertDialog
            open={batchDeleteOpen}
            onOpenChange={(open) => {
              if (batchOperation !== "delete") setBatchDeleteOpen(open);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t("works.confirmBatchDelete")}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {t("works.batchDeleteDescription", {
                    count: selectedIds.length,
                  })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={batchOperation === "delete"}>
                  {t("common.cancel")}
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => void handleBatchDelete()}
                  disabled={
                    batchOperation === "delete" || selectedIds.length === 0
                  }
                >
                  {batchOperation === "delete"
                    ? t("common.deleting")
                    : t("common.confirmDelete")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog
            open={deleteTarget !== null}
            onOpenChange={(open) => {
              if (!open && !deletingSingle) setDeleteTarget(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t("works.confirmDelete")}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t("works.deleteDescription")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deletingSingle}>
                  {t("common.cancel")}
                </AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => void handleSingleDelete()}
                  disabled={deletingSingle}
                >
                  {deletingSingle
                    ? t("common.deleting")
                    : t("common.confirmDelete")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </section>
  );
}
