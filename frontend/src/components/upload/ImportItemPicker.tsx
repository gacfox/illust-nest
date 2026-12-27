import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Images,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";

import { AuthImage } from "@/components/AuthImage";
import { useImportText } from "@/components/imports/i18n";
import { MobileBottomSheet } from "@/components/mobile/MobileBottomSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { importService } from "@/services";
import type { ImportItem } from "@/types/import";
import { cn } from "@/lib/utils";

type ImportItemPickerProps = {
  selectedIds: number[];
  onSelectionChange: (ids: number[]) => void;
  onSelectedItemsChange: (items: ImportItem[]) => void;
  disabled?: boolean;
  refreshToken?: number;
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (
      error as { response?: { data?: { message?: unknown } } }
    ).response?.data?.message;
    if (typeof message === "string" && message) return message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function ImportItemPicker({
  selectedIds,
  onSelectionChange,
  onSelectedItemsChange,
  disabled = false,
  refreshToken = 0,
}: ImportItemPickerProps) {
  const { t } = useTranslation();
  const importText = useImportText();
  const [items, setItems] = useState<ImportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [mobilePickerOpen, setMobilePickerOpen] = useState(false);
  const requestSequence = useRef(0);

  const loadItems = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setLoadError("");
    try {
      const response = await importService.list();
      if (sequence !== requestSequence.current) return;
      if (response.data.code !== 0) {
        throw new Error(response.data.message || importText("loadFailed"));
      }
      setItems(
        (response.data.data?.items ?? []).filter(
          (item) => item.status === "ready" && !item.consumed_work_id,
        ),
      );
      setLoaded(true);
    } catch (error) {
      if (sequence !== requestSequence.current) return;
      console.error("Failed to load pending import items", error);
      setItems([]);
      setLoaded(true);
      setLoadError(getErrorMessage(error, importText("loadFailed")));
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [importText]);

  useEffect(() => {
    void loadItems();
  }, [loadItems, refreshToken]);

  useEffect(
    () => () => {
      requestSequence.current += 1;
    },
    [],
  );

  const itemMap = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  useEffect(() => {
    onSelectedItemsChange(
      selectedIds
        .map((id) => itemMap.get(id))
        .filter((item): item is ImportItem => Boolean(item)),
    );
  }, [itemMap, onSelectedItemsChange, selectedIds]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      item.original_filename.toLocaleLowerCase().includes(query),
    );
  }, [items, search]);

  const unavailableCount = loaded
    ? selectedIds.filter((id) => !itemMap.has(id)).length
    : 0;

  const toggleItem = (itemId: number) => {
    if (disabled) return;
    onSelectionChange(
      selectedIds.includes(itemId)
        ? selectedIds.filter((id) => id !== itemId)
        : [...selectedIds, itemId],
    );
  };

  const moveItem = (itemId: number, direction: -1 | 1) => {
    const from = selectedIds.indexOf(itemId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= selectedIds.length) return;
    const next = [...selectedIds];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onSelectionChange(next);
  };

  const renderPickerContent = (idPrefix: string) => {
    const searchId = `${idPrefix}-import-item-search`;
    return (
      <div className="space-y-3">
        <div>
          <label htmlFor={searchId} className="sr-only">
            {t("common.search")}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id={searchId}
              value={search}
              disabled={disabled}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-9"
              placeholder={t("works.importSource.searchPlaceholder", {
                defaultValue: "Search file name",
              })}
            />
          </div>
        </div>

        {loading && (
          <div
            className="flex min-h-28 items-center justify-center text-sm text-muted-foreground"
            role="status"
          >
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {t("app.loading")}
          </div>
        )}

        {!loading && loadError && (
          <div
            className="space-y-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            <p>{loadError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadItems()}
            >
              <RefreshCw />
              {t("common.refresh")}
            </Button>
          </div>
        )}

        {!loading && !loadError && filteredItems.length === 0 && (
          <div className="flex min-h-28 items-center justify-center rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {items.length === 0
              ? importText("emptyReady")
              : t("common.noData")}
          </div>
        )}

        {!loading && !loadError && filteredItems.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {filteredItems.map((item) => {
              const selectedIndex = selectedIds.indexOf(item.id);
              const selected = selectedIndex >= 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => toggleItem(item.id)}
                  className={cn(
                    "group relative min-w-0 overflow-hidden rounded-md border bg-background text-left transition-colors",
                    selected
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-border hover:border-primary/60",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <AuthImage
                    path={item.thumbnail_path || item.storage_path}
                    alt={item.original_filename}
                    lazy
                    className="aspect-square w-full bg-muted object-cover"
                  />
                  {selected && (
                    <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground shadow-sm">
                      {selectedIndex + 1}
                    </span>
                  )}
                  <span className="flex items-center gap-1.5 p-2">
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/40",
                      )}
                      aria-hidden="true"
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <span
                      className="truncate text-xs font-medium text-foreground"
                      title={item.original_filename}
                    >
                      {item.original_filename}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      className="space-y-4"
      aria-label={importText("inboxTitle")}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            {importText("inboxTitle")}
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t("common.selected", { count: selectedIds.length })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void loadItems()}
        >
          <RefreshCw className={loading ? "animate-spin" : undefined} />
          {t("common.refresh")}
        </Button>
      </div>

      {unavailableCount > 0 && (
        <div
          className="rounded-md bg-destructive/10 p-3 text-xs leading-5 text-destructive"
          role="alert"
        >
          {t("works.importSource.unavailableSelected", {
            count: unavailableCount,
            defaultValue:
              "{{count}} selected image(s) are no longer pending. They may already have been used; remove them and choose ready images again.",
          })}
        </div>
      )}

      <div className="hidden md:block">{renderPickerContent("desktop")}</div>
      <div className="md:hidden">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={disabled}
          onClick={() => setMobilePickerOpen(true)}
        >
          <Images />
          {t("works.importSource.chooseItems", {
            defaultValue: "Choose pending images",
          })}
        </Button>
      </div>

      {selectedIds.length > 0 && (
        <section
          className="space-y-2 border-t border-border pt-3"
          aria-label={t("works.importSource.selectedOrder", {
            defaultValue: "Selected image order",
          })}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {t("works.importSource.selectedOrder", {
                defaultValue: "Selected image order",
              })}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => onSelectionChange([])}
            >
              {t("common.clearSelection")}
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {selectedIds.map((itemId, index) => {
              const item = itemMap.get(itemId);
              const name = item?.original_filename ?? `#${itemId}`;
              return (
                <article
                  key={itemId}
                  className={cn(
                    "min-w-0 overflow-hidden rounded-md border bg-background",
                    item ? "border-border" : "border-destructive/50",
                  )}
                >
                  {item ? (
                    <AuthImage
                      path={item.thumbnail_path || item.storage_path}
                      alt={name}
                      lazy
                      className="aspect-square w-full bg-muted object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square items-center justify-center bg-destructive/5 p-3 text-center text-xs text-destructive">
                      {t("works.importSource.itemUnavailable", {
                        defaultValue: "No longer available",
                      })}
                    </div>
                  )}
                  <div className="space-y-2 p-2">
                    <p
                      className="truncate text-xs font-medium text-foreground"
                      title={name}
                    >
                      {index + 1}. {name}
                    </p>
                    <div className="flex items-center justify-between gap-1 border-t border-border pt-1">
                      <div className="flex items-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={disabled || index === 0}
                          onClick={() => moveItem(itemId, -1)}
                          aria-label={t("works.fields.moveUp")}
                          title={t("works.fields.moveUp")}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={disabled || index === selectedIds.length - 1}
                          onClick={() => moveItem(itemId, 1)}
                          aria-label={t("works.fields.moveDown")}
                          title={t("works.fields.moveDown")}
                        >
                          <ArrowDown />
                        </Button>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={disabled}
                        onClick={() => toggleItem(itemId)}
                        aria-label={t("common.delete")}
                        title={t("common.delete")}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <MobileBottomSheet
        open={mobilePickerOpen}
        onClose={() => setMobilePickerOpen(false)}
        title={t("works.importSource.chooseItems", {
          defaultValue: "Choose pending images",
        })}
        fullHeight
      >
        <div className="p-4">{renderPickerContent("mobile")}</div>
      </MobileBottomSheet>
    </section>
  );
}
