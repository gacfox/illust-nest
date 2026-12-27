import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  ChevronRight,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { collectionService } from "@/services";
import type { Collection } from "@/types/api";

type CollectionTreeData = Collection[] | { items?: Collection[] };

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function MobileCollectionsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestSequence = useRef(0);

  const loadCollections = useCallback(async (): Promise<void> => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError("");
    try {
      const response = await collectionService.getTree();
      if (sequence !== requestSequence.current) return;
      if (response.data.code !== 0) {
        throw new Error(response.data.message || t("collections.loadFailed"));
      }
      const payload = response.data.data as CollectionTreeData;
      setCollections(Array.isArray(payload) ? payload : (payload.items ?? []));
    } catch (reason) {
      if (sequence !== requestSequence.current) return;
      console.error(t("collections.loadFailed"), reason);
      setCollections([]);
      setError(errorMessage(reason, t("collections.loadFailed")));
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadCollections();
  }, [loadCollections]);

  return (
    <div className="space-y-4 p-4">
      <header className="flex min-h-11 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <FolderOpen className="size-5 shrink-0 text-muted-foreground" />
          <h1 className="truncate text-xl font-semibold">{t("collections.title")}</h1>
          <span className="shrink-0 text-sm text-muted-foreground">
            {collections.length}
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          onClick={() => void loadCollections()}
          disabled={loading}
          aria-label={t("common.refresh")}
          title={t("common.refresh")}
        >
          <RefreshCw className={loading ? "size-5 animate-spin" : "size-5"} />
        </Button>
      </header>

      {error && (
        <div
          role="alert"
          className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
        >
          <p className="text-sm text-destructive">{error}</p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full"
            onClick={() => void loadCollections()}
            disabled={loading}
          >
            {t("common.refresh")}
          </Button>
        </div>
      )}

      {loading && collections.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
          {t("app.loading")}
        </div>
      ) : !error && collections.length === 0 ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6 text-center">
          <FolderOpen className="size-9 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {t("collections.noCollections")}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {collections.map((collection) => (
            <button
              type="button"
              key={collection.id}
              className="flex min-h-28 w-full items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/60"
              onClick={() => navigate(`/collections/${collection.id}/works`)}
              aria-label={`${collection.name}: ${t("collections.viewWorks")}`}
            >
              <FolderOpen className="size-6 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-medium">
                  {collection.name}
                </span>
                <span className="mt-1 line-clamp-2 block text-sm leading-5 text-muted-foreground">
                  {collection.description || t("common.noDescription")}
                </span>
                <span className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ImageIcon className="size-3.5" />
                  {t("collections.workCount", { count: collection.work_count })}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default MobileCollectionsPage;
