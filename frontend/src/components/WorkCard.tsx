import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Layers, Star } from "lucide-react";

import { AuthImage } from "@/components/AuthImage";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Work } from "@/types/api";

type WorkCardProps = {
  work: Work;
  onPreview: () => void;
  topLeftOverlay?: ReactNode;
  bottomLeftOverlay?: ReactNode;
  actions?: ReactNode;
  showPublicBadge?: boolean;
  publicAccess?: boolean;
  selected?: boolean;
  density?: "comfortable" | "compact";
  viewMode?: "grid" | "list";
};

export function WorkCard({
  work,
  onPreview,
  topLeftOverlay,
  bottomLeftOverlay,
  actions,
  showPublicBadge = false,
  publicAccess = false,
  selected = false,
  density = "comfortable",
  viewMode = "grid",
}: WorkCardProps) {
  const { t, i18n } = useTranslation();
  const tagNames = work.tags?.map((tag) => tag.name) ?? [];
  const normalizedTagNames = tagNames.map((name) => name.toUpperCase());
  const adultBadge = normalizedTagNames.includes("R18G")
    ? "R18G"
    : normalizedTagNames.includes("R18")
      ? "R18"
      : null;
  const isList = viewMode === "list";
  const isCompact = density === "compact";
  const imageClassName = cn(
    "block w-full object-cover transition-transform duration-300 group-hover:scale-[1.015]",
    isList
      ? isCompact
        ? "h-20 w-28 sm:w-32"
        : "h-28 w-36 sm:w-44"
      : publicAccess || isCompact
        ? "aspect-[4/3]"
        : "aspect-[4/5]",
  );
  const updatedAt = new Intl.DateTimeFormat(i18n.language, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(work.updated_at));

  const previewMedia = work.cover_image ? (
    <AuthImage
      path={work.cover_image.thumbnail_path}
      alt={work.title}
      className={imageClassName}
      lazy
      publicAccess={publicAccess}
    />
  ) : (
    <span
      className={cn(
        imageClassName,
        "flex items-center justify-center bg-muted px-2 text-center text-xs text-muted-foreground",
      )}
    >
      {t("common.noCover")}
    </span>
  );

  return (
    <article
      className={cn(
        "group relative w-full overflow-hidden border border-border/80 bg-card transition-colors hover:border-primary/45 hover:bg-accent/20",
        selected && "border-primary ring-1 ring-primary",
        isList ? "flex items-stretch rounded-md" : "rounded-md",
      )}
      data-selected={selected || undefined}
    >
      <div className="relative shrink-0 overflow-hidden bg-muted">
        {topLeftOverlay && (
          <div className="absolute left-2 top-2 z-20">{topLeftOverlay}</div>
        )}
        {bottomLeftOverlay && (
          <div className="absolute bottom-2 left-2 z-20">
            {bottomLeftOverlay}
          </div>
        )}

        <button
          type="button"
          className="block cursor-pointer overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={onPreview}
          aria-label={t("ariaLabels.viewWorkPreview")}
        >
          {previewMedia}
        </button>

        {(adultBadge || (showPublicBadge && work.is_public)) && (
          <div className="pointer-events-none absolute right-2 top-2 z-10 flex items-center gap-1">
            {showPublicBadge && work.is_public && (
              <Badge className="border-0 bg-black/60 px-1.5 text-[10px] text-white hover:bg-black/60">
                {t("common.public")}
              </Badge>
            )}
            {adultBadge && (
              <Badge className="bg-pink-600 px-1.5 text-[10px] text-white hover:bg-pink-600">
                {adultBadge}
              </Badge>
            )}
          </div>
        )}

        {typeof work.image_count === "number" && work.image_count > 1 && (
          <div className="pointer-events-none absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-sm bg-black/65 px-1.5 py-0.5 text-[11px] text-white">
            <Layers className="h-3 w-3" />
            {work.image_count}
          </div>
        )}
      </div>

      <div
        className={cn(
          "min-w-0",
          isList
            ? "flex min-h-full flex-1 flex-col justify-center gap-1 px-3 py-2"
            : isCompact
              ? "px-2 py-1.5"
              : "px-2.5 py-2",
        )}
      >
        <div className="flex min-w-0 items-start justify-between gap-2">
          <button
            type="button"
            onClick={onPreview}
            className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <h3
              className={cn(
                "truncate font-medium text-foreground",
                isCompact ? "text-xs" : "text-sm",
              )}
              title={work.title}
            >
              {work.title}
            </h3>
          </button>
          {isList && actions && <div className="shrink-0">{actions}</div>}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Star className="h-3 w-3" />
            {work.rating}/5
          </span>
          {isList && <span>{updatedAt}</span>}
          {isList && !work.is_public && showPublicBadge && (
            <span>{t("common.private")}</span>
          )}
        </div>

        {isList && work.description && !isCompact && (
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {work.description}
          </p>
        )}
        {isList && tagNames.length > 0 && (
          <p className="truncate text-[11px] text-muted-foreground/80">
            {tagNames.join(" · ")}
          </p>
        )}
      </div>

      {!isList && actions && (
        <div className="absolute bottom-2 right-2 z-20">{actions}</div>
      )}
    </article>
  );
}
