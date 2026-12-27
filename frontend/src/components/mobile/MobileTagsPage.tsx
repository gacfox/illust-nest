import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  ChevronRight,
  RefreshCw,
  Search,
  Tag as TagIcon,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tagService } from "@/services";
import type { Tag } from "@/types/api";

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function MobileTagsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [activeKeyword, setActiveKeyword] = useState("");
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestSequence = useRef(0);

  const loadTags = useCallback(
    async (search: string): Promise<void> => {
      const sequence = ++requestSequence.current;
      const normalizedSearch = search.trim();
      setActiveKeyword(normalizedSearch);
      setLoading(true);
      setError("");
      try {
        const response = await tagService.list({
          keyword: normalizedSearch || undefined,
          include_count: true,
        });
        if (sequence !== requestSequence.current) return;
        if (response.data.code !== 0) {
          throw new Error(response.data.message || t("tags.loadFailed"));
        }
        setTags(response.data.data?.items ?? []);
      } catch (reason) {
        if (sequence !== requestSequence.current) return;
        console.error(t("tags.loadFailed"), reason);
        setTags([]);
        setError(errorMessage(reason, t("tags.loadFailed")));
      } finally {
        if (sequence === requestSequence.current) setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void loadTags("");
  }, [loadTags]);

  const clearSearch = (): void => {
    setKeyword("");
    void loadTags("");
  };

  return (
    <div className="space-y-4 p-4">
      <header className="flex min-h-11 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <TagIcon className="size-5 shrink-0 text-muted-foreground" />
          <h1 className="truncate text-xl font-semibold">{t("tags.title")}</h1>
          <span className="shrink-0 text-sm text-muted-foreground">{tags.length}</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          onClick={() => void loadTags(activeKeyword)}
          disabled={loading}
          aria-label={t("common.refresh")}
          title={t("common.refresh")}
        >
          <RefreshCw className={loading ? "size-5 animate-spin" : "size-5"} />
        </Button>
      </header>

      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void loadTags(keyword);
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t("tags.searchPlaceholder")}
            className="h-11 pl-9 pr-12"
            aria-label={t("tags.searchPlaceholder")}
          />
          {keyword && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-0 top-1/2 size-11 -translate-y-1/2"
              onClick={clearSearch}
              aria-label={t("ariaLabels.clearInput")}
              title={t("ariaLabels.clearInput")}
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
        <Button
          type="submit"
          variant="outline"
          className="min-h-11 shrink-0"
          disabled={loading}
        >
          {t("common.search")}
        </Button>
      </form>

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
            onClick={() => void loadTags(activeKeyword)}
            disabled={loading}
          >
            {t("common.refresh")}
          </Button>
        </div>
      )}

      {loading && tags.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
          {t("app.loading")}
        </div>
      ) : !error && tags.length === 0 ? (
        <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("tags.noTags")}
        </div>
      ) : (
        <div className="space-y-2">
          {tags.map((tag) => (
            <button
              type="button"
              key={tag.id}
              className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left shadow-xs transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/60"
              onClick={() => navigate(`/?include=${tag.id}`)}
            >
              <TagIcon className="size-5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base font-medium">{tag.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {t("preview.workCount", { count: tag.work_count ?? 0 })}
                </span>
              </span>
              <Badge
                variant={tag.is_system ? "secondary" : "outline"}
                className="max-w-28 shrink-0 truncate"
              >
                {tag.is_system ? t("tags.systemTag") : t("tags.normalTag")}
              </Badge>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default MobileTagsPage;
