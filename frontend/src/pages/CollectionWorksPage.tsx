import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Plus,
  RefreshCw,
  Save,
  Search,
  FolderMinus,
} from "lucide-react";
import { toast } from "sonner";

import { WorkCard } from "@/components/WorkCard";
import { useWorkspace } from "@/components/workspace/useWorkspace";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { collectionService, workService } from "@/services";
import type { Collection, Work } from "@/types/api";

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

export function CollectionWorksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const collectionId = Number(id);
  const { openWork } = useWorkspace();
  const [collection, setCollection] = React.useState<Collection | null>(null);
  const [works, setWorks] = React.useState<Work[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [savingOrder, setSavingOrder] = React.useState(false);
  const [orderDirty, setOrderDirty] = React.useState(false);
  const [removeTarget, setRemoveTarget] = React.useState<Work | null>(null);
  const [removing, setRemoving] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [addKeyword, setAddKeyword] = React.useState("");
  const [availableWorks, setAvailableWorks] = React.useState<Work[]>([]);
  const [availableLoading, setAvailableLoading] = React.useState(false);
  const [availablePage, setAvailablePage] = React.useState(1);
  const [availableTotalPages, setAvailableTotalPages] = React.useState(1);
  const [selectedWorkIds, setSelectedWorkIds] = React.useState<Set<number>>(new Set());
  const [adding, setAdding] = React.useState(false);

  const loadCollection = React.useCallback(async () => {
    if (!Number.isFinite(collectionId) || collectionId <= 0) {
      navigate("/collections", { replace: true });
      return;
    }
    try {
      const res = await collectionService.get(collectionId);
      if (res.data.code === 0) {
        setCollection(res.data.data);
      } else {
        toast.error(res.data.message || t("collections.loadFailed"));
      }
    } catch (error) {
      toast.error(errorMessage(error, t("collections.loadFailed")));
    }
  }, [collectionId, navigate, t]);

  const loadWorks = React.useCallback(async () => {
    if (!Number.isFinite(collectionId) || collectionId <= 0) return;
    setLoading(true);
    try {
      const first = await collectionService.getWorks(collectionId, {
        page: 1,
        page_size: 100,
      });
      if (first.data.code !== 0) {
        setWorks([]);
        toast.error(first.data.message || t("works.loadFailed"));
        return;
      }

      const firstData = first.data.data;
      const allWorks = [...(firstData?.items ?? [])];
      const totalPages = firstData?.total_pages ?? 1;
      if (totalPages > 1) {
        const responses = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            collectionService.getWorks(collectionId, {
              page: index + 2,
              page_size: 100,
            }),
          ),
        );
        for (const response of responses) {
          if (response.data.code !== 0) {
            throw new Error(response.data.message || t("works.loadFailed"));
          }
          allWorks.push(...(response.data.data?.items ?? []));
        }
      }
      setWorks(allWorks);
      setOrderDirty(false);
    } catch (error) {
      console.error(t("works.loadFailed"), error);
      setWorks([]);
      toast.error(errorMessage(error, t("works.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [collectionId, t]);

  React.useEffect(() => {
    void loadCollection();
    void loadWorks();
  }, [loadCollection, loadWorks]);

  const moveWork = (index: number, direction: -1 | 1) => {
    setWorks((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setOrderDirty(true);
  };

  const handleSaveOrder = async () => {
    setSavingOrder(true);
    try {
      const res = await collectionService.updateWorkSortOrder(collectionId, {
        work_ids: works.map((work) => work.id),
      });
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("collections.workspace.orderSaveFailed"));
        return;
      }
      setOrderDirty(false);
      toast.success(t("collections.workspace.orderSaved"));
    } catch (error) {
      toast.error(errorMessage(error, t("collections.workspace.orderSaveFailed")));
    } finally {
      setSavingOrder(false);
    }
  };

  const loadAvailableWorks = async (
    page: number,
    append: boolean,
    search = addKeyword,
  ) => {
    setAvailableLoading(true);
    try {
      const res = await workService.list({
        page,
        page_size: 50,
        keyword: search.trim() || undefined,
        sort_by: "created_at",
        sort_order: "desc",
      });
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("works.loadFailed"));
        return;
      }
      const memberIds = new Set(works.map((work) => work.id));
      const items = (res.data.data?.items ?? []).filter((work) => !memberIds.has(work.id));
      setAvailableWorks((current) => (append ? [...current, ...items] : items));
      setAvailablePage(res.data.data?.page ?? page);
      setAvailableTotalPages(res.data.data?.total_pages ?? 1);
    } catch (error) {
      toast.error(errorMessage(error, t("works.loadFailed")));
    } finally {
      setAvailableLoading(false);
    }
  };

  const openAddDialog = () => {
    setAddKeyword("");
    setAvailableWorks([]);
    setSelectedWorkIds(new Set());
    setAddOpen(true);
    void loadAvailableWorks(1, false, "");
  };

  const handleAddWorks = async () => {
    if (selectedWorkIds.size === 0) return;
    setAdding(true);
    try {
      const res = await collectionService.addWorks(collectionId, {
        work_ids: Array.from(selectedWorkIds),
      });
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("collections.workspace.addFailed"));
        return;
      }
      toast.success(
        t("collections.workspace.addSuccess", { count: selectedWorkIds.size }),
      );
      setAddOpen(false);
      setSelectedWorkIds(new Set());
      await Promise.all([loadWorks(), loadCollection()]);
    } catch (error) {
      toast.error(errorMessage(error, t("collections.workspace.addFailed")));
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const res = await collectionService.removeWorks(collectionId, [removeTarget.id]);
      if (res.data.code !== 0) {
        toast.error(res.data.message || t("collections.workspace.removeFailed"));
        return;
      }
      toast.success(t("collections.workspace.removeSuccess"));
      setRemoveTarget(null);
      await Promise.all([loadWorks(), loadCollection()]);
    } catch (error) {
      toast.error(errorMessage(error, t("collections.workspace.removeFailed")));
    } finally {
      setRemoving(false);
    }
  };

  const collectionName = collection?.name ?? t("collections.title");

  return (
    <div className="min-h-full space-y-5 p-6">
      <div className="flex flex-col gap-4 border-b border-border pb-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="mt-0.5 shrink-0"
            onClick={() => navigate("/collections")}
            aria-label={t("collections.returnToCollections")}
            title={t("collections.returnToCollections")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{collectionName}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {collection?.description || t("common.noDescription")}
              <span className="ml-2 whitespace-nowrap">
                {t("collections.workCount", { count: works.length })}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void Promise.all([loadCollection(), loadWorks()])}
            disabled={loading}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleSaveOrder()}
            disabled={!orderDirty || savingOrder || works.length < 2}
          >
            <Save className="mr-2 h-4 w-4" />
            {savingOrder ? t("common.saving") : t("collections.workspace.saveOrder")}
          </Button>
          <Button size="sm" onClick={openAddDialog}>
            <Plus className="mr-2 h-4 w-4" />
            {t("collections.workspace.addWorks")}
          </Button>
        </div>
      </div>

      {loading && works.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">
          {t("app.loading")}
        </div>
      ) : works.length === 0 ? (
        <div className="flex flex-col items-center gap-3 border-b border-border py-16">
          <p className="text-sm text-muted-foreground">{t("collections.noWorks")}</p>
          <Button variant="outline" size="sm" onClick={openAddDialog}>
            <Plus className="mr-2 h-4 w-4" />
            {t("collections.workspace.addWorks")}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {works.map((work, index) => (
            <div key={work.id} className="min-w-0">
              <WorkCard
                work={work}
                showPublicBadge
                onPreview={() => openWork(work.id, work.title)}
                bottomLeftOverlay={
                  <div className="flex items-center gap-0.5 rounded-md border border-border/70 bg-background/90 p-0.5 opacity-0 shadow-sm backdrop-blur transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={index === 0 || savingOrder}
                      onClick={() => moveWork(index, -1)}
                      aria-label={t("works.fields.moveUp")}
                      title={t("works.fields.moveUp")}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled={index === works.length - 1 || savingOrder}
                      onClick={() => moveWork(index, 1)}
                      aria-label={t("works.fields.moveDown")}
                      title={t("works.fields.moveDown")}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground"
                      onClick={() => setRemoveTarget(work)}
                      aria-label={t("collections.workspace.removeFromCollection")}
                      title={t("collections.workspace.removeFromCollection")}
                    >
                      <FolderMinus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                }
              />
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          if (!adding) setAddOpen(open);
        }}
      >
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("collections.workspace.addWorks")}</DialogTitle>
            <DialogDescription>
              {t("collections.workspace.addWorksDescription")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setSelectedWorkIds(new Set());
              void loadAvailableWorks(1, false);
            }}
          >
            <Input
              value={addKeyword}
              onChange={(event) => setAddKeyword(event.target.value)}
              placeholder={t("works.searchPlaceholder")}
            />
            <Button type="submit" variant="outline" disabled={availableLoading}>
              <Search className="mr-2 h-4 w-4" />
              {t("common.search")}
            </Button>
          </form>
          <div className="min-h-48 flex-1 overflow-y-auto border-y border-border">
            {availableLoading && availableWorks.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                {t("app.loading")}
              </div>
            ) : availableWorks.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                {t("collections.workspace.noAvailableWorks")}
              </div>
            ) : (
              <div className="divide-y divide-border">
                {availableWorks.map((work) => {
                  const checked = selectedWorkIds.has(work.id);
                  return (
                    <label
                      key={work.id}
                      className="flex cursor-pointer items-center gap-3 px-2 py-3 hover:bg-accent/50"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(value) => {
                          setSelectedWorkIds((current) => {
                            const next = new Set(current);
                            if (value === true) next.add(work.id);
                            else next.delete(work.id);
                            return next;
                          });
                        }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{work.title}</span>
                        <span className="text-xs text-muted-foreground">ID {work.id}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {t("statistics.imageCountShort", { count: work.image_count ?? 0 })}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            {availablePage < availableTotalPages && (
              <div className="border-t border-border p-2 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={availableLoading}
                  onClick={() => void loadAvailableWorks(availablePage + 1, true)}
                >
                  {availableLoading ? t("app.loading") : t("collections.workspace.loadMore")}
                </Button>
              </div>
            )}
          </div>
          <DialogFooter className="items-center sm:justify-between">
            <span className="text-xs text-muted-foreground">
              {t("common.selected", { count: selectedWorkIds.size })}
            </span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setAddOpen(false)} disabled={adding}>
                {t("common.cancel")}
              </Button>
              <Button onClick={() => void handleAddWorks()} disabled={adding || selectedWorkIds.size === 0}>
                {adding ? t("common.creating") : t("common.confirm")}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !removing) setRemoveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("collections.workspace.removeFromCollection")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("collections.workspace.removeDescription", { title: removeTarget?.title ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={removing}
              onClick={(event) => {
                event.preventDefault();
                void handleRemove();
              }}
            >
              {removing ? t("common.deleting") : t("common.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
