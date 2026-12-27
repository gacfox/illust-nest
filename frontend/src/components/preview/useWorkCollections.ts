import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { collectionService } from "@/services";
import type { Collection } from "@/types/api";

export function useWorkCollections(workId: number) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [initialIds, setInitialIds] = useState<number[]>([]);
  const [error, setError] = useState("");

  const load = async (): Promise<void> => {
    if (!workId) return;
    setLoading(true);
    setError("");
    try {
      const [treeRes, selectedRes] = await Promise.all([
        collectionService.getTree(),
        collectionService.getByWork(workId),
      ]);
      if (treeRes.data.code !== 0) {
        setCollections([]);
        setError(treeRes.data.message || t("collections.loadFailed"));
        return;
      }
      const data = treeRes.data.data as
        | Collection[]
        | { items?: Collection[] };
      setCollections(Array.isArray(data) ? data : (data.items ?? []));
      if (selectedRes.data.code === 0) {
        const ids = (selectedRes.data.data?.items ?? []).map((item) => item.id);
        setSelectedIds(ids);
        setInitialIds(ids);
      } else {
        setSelectedIds([]);
        setInitialIds([]);
      }
    } catch (loadError) {
      console.error(t("collections.loadFailed"), loadError);
      setCollections([]);
      setError(t("collections.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  const openDialog = async (): Promise<void> => {
    setOpen(true);
    await load();
  };

  const toggle = (collectionId: number): void => {
    setSelectedIds((current) =>
      current.includes(collectionId)
        ? current.filter((id) => id !== collectionId)
        : [...current, collectionId],
    );
  };

  const changed =
    selectedIds.length !== initialIds.length ||
    selectedIds.some((id) => !initialIds.includes(id)) ||
    initialIds.some((id) => !selectedIds.includes(id));

  const save = async (): Promise<void> => {
    if (!workId) return;
    const toAdd = selectedIds.filter((id) => !initialIds.includes(id));
    const toRemove = initialIds.filter((id) => !selectedIds.includes(id));
    if (toAdd.length === 0 && toRemove.length === 0) {
      setOpen(false);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const response = await collectionService.syncByWork(workId, {
        collection_ids: selectedIds,
      });
      if (response.data.code !== 0) {
        setError(response.data.message || t("preview.updateCollectionsFailed"));
        return;
      }
      setOpen(false);
      setInitialIds(selectedIds);
      if (toAdd.length > 0 && toRemove.length > 0) {
        toast.success(
          t("preview.collectionsUpdatedBoth", {
            added: toAdd.length,
            removed: toRemove.length,
          }),
        );
      } else if (toAdd.length > 0) {
        toast.success(t("preview.collectionsAdded", { count: toAdd.length }));
      } else {
        toast.success(
          t("preview.collectionsRemoved", { count: toRemove.length }),
        );
      }
    } catch (saveError: unknown) {
      const message =
        typeof saveError === "object" &&
        saveError !== null &&
        "response" in saveError &&
        typeof (saveError as { response?: { data?: { message?: string } } })
          .response?.data?.message === "string"
          ? (saveError as { response?: { data?: { message?: string } } })
              .response!.data!.message!
          : t("preview.updateCollectionsFailed");
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const onOpenChange = (nextOpen: boolean): void => {
    setOpen(nextOpen);
    if (!nextOpen) setError("");
  };

  return {
    open,
    loading,
    saving,
    collections,
    selectedIds,
    error,
    changed,
    openDialog,
    onOpenChange,
    toggle,
    save,
  };
}
