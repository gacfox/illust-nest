import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowUpRight,
  FolderKanban,
  Image,
  Images,
  RefreshCw,
  Tags,
} from "lucide-react";
import { toast } from "sonner";

import { AuthImage } from "@/components/AuthImage";
import { useWorkspace } from "@/components/workspace/useWorkspace";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { systemService } from "@/services";
import type { DuplicateImageGroup, SystemStatistics } from "@/types/api";

const emptyStatistics: SystemStatistics = {
  work_count: 0,
  image_count: 0,
  tag_count: 0,
  collection_count: 0,
  duplicate_image_groups: [],
};

export function StatisticsPage() {
  const { t, i18n } = useTranslation();
  const { openWork } = useWorkspace();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<SystemStatistics>(emptyStatistics);
  const [previewGroup, setPreviewGroup] = useState<DuplicateImageGroup | null>(null);

  const loadStatistics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await systemService.getStatistics();
      if (res.data.code === 0) {
        setStats({ ...emptyStatistics, ...res.data.data });
      } else {
        toast.error(res.data.message || t("statistics.loadFailed"));
      }
    } catch (err) {
      console.error(t("statistics.loadFailed"), err);
      toast.error(t("statistics.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadStatistics();
  }, [loadStatistics]);

  const summary = [
    { label: t("statistics.workCount"), value: stats.work_count, icon: Images },
    { label: t("statistics.imageCount"), value: stats.image_count, icon: Image },
    { label: t("statistics.tagCount"), value: stats.tag_count, icon: Tags },
    {
      label: t("statistics.collectionCount"),
      value: stats.collection_count,
      icon: FolderKanban,
    },
  ];

  return (
    <div className="min-h-full space-y-6 p-6">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div>
          <h2 className="text-base font-semibold">{t("statistics.title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("statistics.duplicateImagesDescription", {
              count: stats.duplicate_image_groups.length,
            })}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadStatistics()}
          disabled={loading}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </Button>
      </div>

      <div className="grid grid-cols-2 border-y border-border lg:grid-cols-4">
        {summary.map(({ label, value, icon: Icon }, index) => (
          <div
            key={label}
            className={`flex items-center gap-4 px-4 py-5 ${index > 0 ? "border-l border-border" : ""} ${index === 2 ? "border-l-0 border-t lg:border-l lg:border-t-0" : ""} ${index === 3 ? "border-t lg:border-t-0" : ""}`}
          >
            <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {loading && stats === emptyStatistics
                  ? "—"
                  : value.toLocaleString(i18n.language)}
              </div>
            </div>
          </div>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold">{t("statistics.duplicateImages")}</h3>
          <span className="text-xs text-muted-foreground">
            {stats.duplicate_image_groups.length}
          </span>
        </div>

        {loading && stats.duplicate_image_groups.length === 0 ? (
          <div className="border-y border-border py-12 text-center text-sm text-muted-foreground">
            {t("app.loading")}
          </div>
        ) : stats.duplicate_image_groups.length === 0 ? (
          <div className="border-y border-border py-12 text-center text-sm text-muted-foreground">
            {t("statistics.noDuplicates")}
          </div>
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {stats.duplicate_image_groups.map((group) => (
              <article key={group.image_hash} className="grid gap-4 py-4 md:grid-cols-[160px_minmax(0,1fr)]">
                <button
                  type="button"
                  className="group relative h-28 w-full overflow-hidden rounded-md border border-border bg-muted text-left md:w-40"
                  onClick={() => setPreviewGroup(group)}
                  disabled={!group.preview_thumbnail_path}
                  aria-label={t("ariaLabels.hashPreview", { hash: group.image_hash })}
                >
                  {group.preview_thumbnail_path ? (
                    <AuthImage
                      path={group.preview_thumbnail_path}
                      alt={group.image_hash}
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                      lazy
                    />
                  ) : (
                    <span className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      {t("statistics.noPreview")}
                    </span>
                  )}
                </button>
                <div className="min-w-0">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <code className="min-w-0 break-all text-xs text-muted-foreground">
                      {group.image_hash}
                    </code>
                    <span className="shrink-0 text-xs font-medium text-foreground">
                      {t("statistics.duplicateCount", { count: group.total_images })}
                    </span>
                  </div>
                  <div className="divide-y divide-border/60 rounded-md border border-border/70">
                    {group.works.map((work) => (
                      <button
                        type="button"
                        key={`${group.image_hash}-${work.work_id}`}
                        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-accent/50"
                        onClick={() => openWork(work.work_id)}
                      >
                        <span className="text-sm font-medium">
                          {t("statistics.workId")}: {work.work_id}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-muted-foreground">
                          {t("statistics.imageCountShort", { count: work.duplicate_count })}
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={Boolean(previewGroup)}
        onOpenChange={(open) => {
          if (!open) setPreviewGroup(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("statistics.previewTitle")}</DialogTitle>
            <DialogDescription className="break-all">
              {previewGroup?.image_hash}
            </DialogDescription>
          </DialogHeader>
          {previewGroup?.preview_thumbnail_path ? (
            <AuthImage
              path={previewGroup.preview_thumbnail_path}
              alt={`duplicate-${previewGroup.image_hash}`}
              className="max-h-[70vh] w-full rounded-md border border-border object-contain"
            />
          ) : (
            <div className="text-sm text-muted-foreground">{t("statistics.noPreview")}</div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
