import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

import { WorkCard } from "@/components/WorkCard";
import { Button } from "@/components/ui/button";
import { collectionService } from "@/services";
import type { Collection, Work } from "@/types/api";

const PAGE_SIZE = 24;

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function MobileCollectionWorksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const collectionId = Number(id);
  const validId = Number.isInteger(collectionId) && collectionId > 0;
  const [collection, setCollection] = useState<Collection | null>(null);
  const [works, setWorks] = useState<Work[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [collectionError, setCollectionError] = useState("");
  const [worksError, setWorksError] = useState("");
  const worksRequestSequence = useRef(0);
  const collectionRequestSequence = useRef(0);

  const loadCollection = useCallback(async (): Promise<void> => {
    if (!validId) return;
    const sequence = ++collectionRequestSequence.current;
    setCollectionError("");
    try {
      const response = await collectionService.get(collectionId);
      if (sequence !== collectionRequestSequence.current) return;
      if (response.data.code !== 0) {
        throw new Error(response.data.message || t("collections.loadFailed"));
      }
      setCollection(response.data.data);
    } catch (reason) {
      if (sequence !== collectionRequestSequence.current) return;
      console.error(t("collections.loadFailed"), reason);
      setCollection(null);
      setCollectionError(errorMessage(reason, t("collections.loadFailed")));
    }
  }, [collectionId, t, validId]);

  const loadWorks = useCallback(
    async (requestedPage: number): Promise<void> => {
      if (!validId) return;
      const sequence = ++worksRequestSequence.current;
      setLoading(true);
      setWorksError("");
      try {
        const response = await collectionService.getWorks(collectionId, {
          page: requestedPage,
          page_size: PAGE_SIZE,
        });
        if (sequence !== worksRequestSequence.current) return;
        if (response.data.code !== 0) {
          throw new Error(response.data.message || t("works.loadFailed"));
        }
        const data = response.data.data;
        setWorks(data.items ?? []);
        setPage(data.page || requestedPage);
        setTotal(data.total ?? 0);
        setTotalPages(Math.max(1, data.total_pages || 1));
      } catch (reason) {
        if (sequence !== worksRequestSequence.current) return;
        console.error(t("works.loadFailed"), reason);
        setWorks([]);
        setWorksError(errorMessage(reason, t("works.loadFailed")));
      } finally {
        if (sequence === worksRequestSequence.current) setLoading(false);
      }
    },
    [collectionId, t, validId],
  );

  useEffect(() => {
    if (!validId) {
      navigate("/collections", { replace: true });
      return;
    }
    setCollection(null);
    setWorks([]);
    setPage(1);
    setTotal(0);
    setTotalPages(1);
    void loadCollection();
    void loadWorks(1);
  }, [loadCollection, loadWorks, navigate, validId]);

  const refresh = (): void => {
    void Promise.all([loadCollection(), loadWorks(page)]);
  };

  const changePage = async (nextPage: number): Promise<void> => {
    await loadWorks(nextPage);
    document.querySelector("main")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const error = collectionError || worksError;

  return (
    <div className="space-y-4 p-4">
      <header className="space-y-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            onClick={() => navigate("/collections")}
            aria-label={t("collections.returnToCollections")}
            title={t("collections.returnToCollections")}
          >
            <ArrowLeft className="size-5" />
          </Button>
          <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">
            {collection?.name ?? t("collections.title")}
          </h1>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            onClick={refresh}
            disabled={loading}
            aria-label={t("common.refresh")}
            title={t("common.refresh")}
          >
            <RefreshCw className={loading ? "size-5 animate-spin" : "size-5"} />
          </Button>
        </div>
        <div className="space-y-1">
          <p className="text-sm leading-5 text-muted-foreground">
            {collection?.description || t("common.noDescription")}
          </p>
          <p className="text-xs text-muted-foreground">
            {t("collections.workCount", { count: total })}
          </p>
        </div>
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
            onClick={refresh}
            disabled={loading}
          >
            {t("common.refresh")}
          </Button>
        </div>
      )}

      {loading && works.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
          {t("app.loading")}
        </div>
      ) : !worksError && works.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("collections.noWorks")}
        </div>
      ) : (
        <div
          className="grid grid-cols-2 gap-3"
          aria-busy={loading}
          aria-label={collection?.name ?? t("collections.title")}
        >
          {works.map((work) => (
            <div key={work.id} className="min-w-0">
              <WorkCard
                work={work}
                density="compact"
                showPublicBadge
                onPreview={() => navigate(`/works/${work.id}/preview`)}
              />
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && !worksError && (
        <nav className="flex items-center gap-3 pt-2" aria-label={t("collections.title")}>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            disabled={loading || page <= 1}
            onClick={() => void changePage(page - 1)}
          >
            <ChevronLeft className="size-4" />
            {t("lightbox.prev")}
          </Button>
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            disabled={loading || page >= totalPages}
            onClick={() => void changePage(page + 1)}
          >
            {t("lightbox.next")}
            <ChevronRight className="size-4" />
          </Button>
        </nav>
      )}
    </div>
  );
}

export default MobileCollectionWorksPage;
