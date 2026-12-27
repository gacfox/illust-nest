import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Grid2X2,
  List,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import { MobileBottomSheet } from "@/components/mobile/MobileBottomSheet";
import { WorkCard } from "@/components/WorkCard";
import { WorksFilters } from "@/components/works/WorksFilters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorksQuery } from "@/hooks/useWorksQuery";
import { cn } from "@/lib/utils";
import { tagService } from "@/services";
import type { Tag, Work } from "@/types/api";

export function MobileWorksBrowser({
  publicMode = false,
  onPreview,
}: {
  publicMode?: boolean;
  onPreview: (work: Work) => void;
}) {
  const { t } = useTranslation();
  const {
    works,
    total,
    loading,
    loadingMore,
    hasMore,
    hasError,
    query,
    updateQuery,
    resetQuery,
    loadMore,
    refresh,
  } = useWorksQuery(publicMode);
  const [tags, setTags] = useState<Tag[]>([]);
  const [keyword, setKeyword] = useState(query.keyword);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  const activeFilterCount =
    query.includedTagIds.length +
    query.excludedTagIds.length +
    (query.ratingMin !== 0 || query.ratingMax !== 5 ? 1 : 0) +
    (!publicMode && query.isPublic !== "all" ? 1 : 0);

  useEffect(() => {
    setKeyword(query.keyword);
  }, [query.keyword]);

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
    if (!sentinel || !hasMore || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "320px 0px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  return (
    <section className="min-h-full bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto w-full max-w-7xl space-y-3 px-3 py-3 sm:px-4">
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              updateQuery({ keyword: keyword.trim() });
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={t("works.searchPlaceholder")}
                aria-label={t("common.search")}
                className="h-10 bg-background pl-9 pr-9 text-base shadow-none sm:text-sm"
              />
              {keyword && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                  onClick={() => {
                    setKeyword("");
                    updateQuery({ keyword: "" });
                  }}
                  aria-label={t("ariaLabels.clearInput")}
                  title={t("common.clear")}
                >
                  <X />
                </Button>
              )}
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="icon-lg"
              aria-label={t("common.search")}
              title={t("common.search")}
            >
              <Search />
            </Button>
          </form>

          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-10 px-3"
              onClick={() => setFiltersOpen(true)}
              aria-haspopup="dialog"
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

            <span
              className="min-w-0 flex-1 truncate text-xs text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              {loading ? t("app.loading") : t("preview.workCount", { count: total })}
            </span>

            <div className="flex shrink-0 items-center rounded-md border border-border bg-background p-0.5">
              <Button
                type="button"
                variant={viewMode === "grid" ? "secondary" : "ghost"}
                size="icon-sm"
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
                size="icon-sm"
                onClick={() => setViewMode("list")}
                title={t("works.workspace.list")}
                aria-label={t("works.workspace.list")}
                aria-pressed={viewMode === "list"}
              >
                <List />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-4 sm:pt-4">
        {loading ? (
          <div className="flex min-h-[50dvh] items-center justify-center gap-2 text-sm text-muted-foreground">
            <RefreshCw className="h-4 w-4 animate-spin" />
            {t("app.loading")}
          </div>
        ) : hasError && works.length === 0 ? (
          <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 px-4 text-center text-sm text-muted-foreground">
            <p>
              {publicMode ? t("publicWorks.loadFailed") : t("works.loadFailed")}
            </p>
            <Button type="button" variant="outline" onClick={refresh}>
              <RefreshCw />
              {t("common.refresh")}
            </Button>
          </div>
        ) : works.length === 0 ? (
          <div className="flex min-h-[50dvh] items-center justify-center px-4 text-center text-sm text-muted-foreground">
            {publicMode ? t("publicWorks.noWorks") : t("works.noWorks")}
          </div>
        ) : (
          <>
            <div
              className={cn(
                viewMode === "grid"
                  ? "grid grid-cols-2 gap-3 min-[720px]:grid-cols-3 min-[1100px]:grid-cols-4"
                  : "space-y-2",
              )}
            >
              {works.map((work) => (
                <WorkCard
                  key={work.id}
                  work={work}
                  viewMode={viewMode}
                  showPublicBadge
                  publicAccess={publicMode}
                  onPreview={() => onPreview(work)}
                />
              ))}
            </div>

            {hasError && (
              <div className="mt-5 flex flex-col items-center justify-center gap-3 text-center text-xs text-destructive">
                <span>
                  {publicMode
                    ? t("publicWorks.loadFailed")
                    : t("works.loadFailed")}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={refresh}>
                  <RefreshCw />
                  {t("common.refresh")}
                </Button>
              </div>
            )}

            <div
              ref={loadMoreRef}
              className="flex min-h-16 items-center justify-center py-4 text-xs text-muted-foreground"
              role="status"
              aria-live="polite"
            >
              {loadingMore && (
                <span className="inline-flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  {t("app.loading")}
                </span>
              )}
              {!hasMore && !loadingMore && !hasError && total > 24 && (
                <span>{t("app.noMore")}</span>
              )}
            </div>
          </>
        )}
      </main>

      <MobileBottomSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t("works.filter")}
      >
        <WorksFilters
          query={query}
          tags={tags}
          publicMode={publicMode}
          onChange={updateQuery}
          onReset={resetQuery}
        />
        <div className="border-t border-border bg-background p-3">
          <Button
            type="button"
            className="h-10 w-full"
            onClick={() => setFiltersOpen(false)}
          >
            {t("common.apply")}
          </Button>
        </div>
      </MobileBottomSheet>
    </section>
  );
}
