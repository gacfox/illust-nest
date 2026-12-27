import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  FolderKanban,
  Image as ImageIcon,
  Images,
  RefreshCw,
  Tags,
} from "lucide-react";

import { AuthImage } from "@/components/AuthImage";
import { Button } from "@/components/ui/button";
import { systemService } from "@/services";
import type { SystemStatistics } from "@/types/api";

const emptyStatistics: SystemStatistics = {
  work_count: 0,
  image_count: 0,
  tag_count: 0,
  collection_count: 0,
  duplicate_image_groups: [],
};

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

export function MobileStatisticsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [stats, setStats] = useState<SystemStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestSequence = useRef(0);

  const loadStatistics = useCallback(async (): Promise<void> => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError("");
    try {
      const response = await systemService.getStatistics();
      if (sequence !== requestSequence.current) return;
      if (response.data.code !== 0) {
        throw new Error(response.data.message || t("statistics.loadFailed"));
      }
      setStats({
        ...emptyStatistics,
        ...response.data.data,
        duplicate_image_groups: response.data.data.duplicate_image_groups ?? [],
      });
    } catch (reason) {
      if (sequence !== requestSequence.current) return;
      console.error(t("statistics.loadFailed"), reason);
      setError(errorMessage(reason, t("statistics.loadFailed")));
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadStatistics();
  }, [loadStatistics]);

  const summary = [
    { label: t("statistics.workCount"), value: stats?.work_count ?? 0, icon: Images },
    { label: t("statistics.imageCount"), value: stats?.image_count ?? 0, icon: ImageIcon },
    { label: t("statistics.tagCount"), value: stats?.tag_count ?? 0, icon: Tags },
    {
      label: t("statistics.collectionCount"),
      value: stats?.collection_count ?? 0,
      icon: FolderKanban,
    },
  ];
  const duplicateGroups = stats?.duplicate_image_groups ?? [];

  return (
    <div className="space-y-5 p-4">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 truncate text-xl font-semibold">
            {t("statistics.title")}
          </h1>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0"
            onClick={() => void loadStatistics()}
            disabled={loading}
          >
            <RefreshCw className={loading ? "size-4 animate-spin" : "size-4"} />
            {t("common.refresh")}
          </Button>
        </div>
        <p className="text-sm leading-5 text-muted-foreground">
          {t("statistics.duplicateImagesDescription", {
            count: duplicateGroups.length,
          })}
        </p>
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
            onClick={() => void loadStatistics()}
            disabled={loading}
          >
            {t("common.refresh")}
          </Button>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3">
        {summary.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-card p-4 shadow-xs">
            <dt className="flex items-center gap-2 text-xs text-muted-foreground">
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{label}</span>
            </dt>
            <dd className="mt-2 text-2xl font-semibold tabular-nums">
              {loading && !stats ? "—" : value.toLocaleString(i18n.language)}
            </dd>
          </div>
        ))}
      </dl>

      <section className="space-y-3" aria-labelledby="mobile-duplicates-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="mobile-duplicates-title" className="text-base font-semibold">
            {t("statistics.duplicateImages")}
          </h2>
          <span className="text-sm text-muted-foreground">{duplicateGroups.length}</span>
        </div>

        {loading && !stats ? (
          <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
            {t("app.loading")}
          </div>
        ) : !stats ? null : duplicateGroups.length === 0 ? (
          <div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t("statistics.noDuplicates")}
          </div>
        ) : (
          <div className="space-y-4">
            {duplicateGroups.map((group) => (
              <article
                key={group.image_hash}
                className="space-y-3 rounded-xl border bg-card p-3 shadow-xs"
              >
                <div className="h-44 w-full overflow-hidden rounded-lg border bg-muted">
                  {group.preview_thumbnail_path ? (
                    <AuthImage
                      path={group.preview_thumbnail_path}
                      alt={group.image_hash}
                      className="h-full w-full object-cover"
                      lazy
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                      {t("statistics.noPreview")}
                    </div>
                  )}
                </div>
                <div className="space-y-1 px-1">
                  <code className="block break-all text-xs leading-5 text-muted-foreground">
                    {group.image_hash}
                  </code>
                  <p className="text-sm font-medium">
                    {t("statistics.duplicateCount", { count: group.total_images })}
                  </p>
                </div>
                <div className="space-y-2">
                  {group.works.map((work) => (
                    <button
                      type="button"
                      key={`${group.image_hash}-${work.work_id}`}
                      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/70"
                      onClick={() => navigate(`/works/${work.work_id}/preview`)}
                      aria-label={`${t("statistics.workId")} ${work.work_id}: ${t("common.preview")}`}
                    >
                      <span className="text-sm font-medium">
                        {t("statistics.workId")}: {work.work_id}
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                        {t("statistics.imageCountShort", {
                          count: work.duplicate_count,
                        })}
                        <ArrowUpRight className="size-4" />
                      </span>
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default MobileStatisticsPage;
