import { useTranslation } from "react-i18next";
import { ArrowDown, ArrowUp, Ban, Check, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type {
  PublicStatusFilter,
  WorksQuery,
  WorksQueryPatch,
  WorkSortBy,
  WorkSortOrder,
} from "@/hooks/useWorksQuery";
import type { Tag } from "@/types/api";

interface WorksFiltersProps {
  query: WorksQuery;
  tags: Tag[];
  publicMode: boolean;
  onChange: (patch: WorksQueryPatch) => void;
  onReset: () => void;
}

export function WorksFilters({
  query,
  tags,
  publicMode,
  onChange,
  onReset,
}: WorksFiltersProps) {
  const { t } = useTranslation();

  const toggleTag = (tagId: number, mode: "include" | "exclude") => {
    const included = query.includedTagIds.includes(tagId);
    const excluded = query.excludedTagIds.includes(tagId);
    if (mode === "include") {
      onChange({
        includedTagIds: included
          ? query.includedTagIds.filter((id) => id !== tagId)
          : [...query.includedTagIds, tagId],
        excludedTagIds: query.excludedTagIds.filter((id) => id !== tagId),
      });
    } else {
      onChange({
        excludedTagIds: excluded
          ? query.excludedTagIds.filter((id) => id !== tagId)
          : [...query.excludedTagIds, tagId],
        includedTagIds: query.includedTagIds.filter((id) => id !== tagId),
      });
    }
  };

  const sortOptions: Array<{
    value: `${WorkSortBy}:${WorkSortOrder}`;
    label: string;
    ascending: boolean;
  }> = [
    {
      value: "created_at:desc",
      label: t("works.sortOptions.createdAtDesc"),
      ascending: false,
    },
    {
      value: "created_at:asc",
      label: t("works.sortOptions.createdAtAsc"),
      ascending: true,
    },
    {
      value: "updated_at:desc",
      label: t("works.sortOptions.updatedAtDesc"),
      ascending: false,
    },
    {
      value: "updated_at:asc",
      label: t("works.sortOptions.updatedAtAsc"),
      ascending: true,
    },
    {
      value: "rating:desc",
      label: t("works.sortOptions.ratingDesc"),
      ascending: false,
    },
    {
      value: "rating:asc",
      label: t("works.sortOptions.ratingAsc"),
      ascending: true,
    },
    {
      value: "title:asc",
      label: t("works.sortOptions.titleAsc"),
      ascending: true,
    },
    {
      value: "title:desc",
      label: t("works.sortOptions.titleDesc"),
      ascending: false,
    },
  ];

  return (
    <aside className="w-full shrink-0 space-y-5 border-b border-border bg-muted/15 p-4 lg:w-72 lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t("works.filter")}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onReset}
          title={t("common.reset")}
        >
          <RotateCcw />
          {t("common.reset")}
        </Button>
      </div>

      <section className="space-y-2">
        <h3 className="text-xs font-medium text-foreground">
          {t("tags.filterByTags")}
        </h3>
        <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
          {tags.length === 0 ? (
            <p className="py-2 text-xs text-muted-foreground">
              {t("common.noTags")}
            </p>
          ) : (
            tags.map((tag) => {
              const included = query.includedTagIds.includes(tag.id);
              const excluded = query.excludedTagIds.includes(tag.id);
              return (
                <div
                  key={tag.id}
                  className={cn(
                    "flex min-w-0 items-center gap-1 rounded-sm border border-transparent px-1 py-1",
                    (included || excluded) && "border-border bg-background",
                  )}
                >
                  <span
                    className="min-w-0 flex-1 truncate px-1 text-xs"
                    title={tag.name}
                  >
                    {tag.name}
                  </span>
                  <Button
                    type="button"
                    variant={included ? "default" : "ghost"}
                    size="icon-xs"
                    aria-label={`${t("tags.includeTags")}: ${tag.name}`}
                    aria-pressed={included}
                    onClick={() => toggleTag(tag.id, "include")}
                  >
                    <Check />
                  </Button>
                  <Button
                    type="button"
                    variant={excluded ? "destructive" : "ghost"}
                    size="icon-xs"
                    aria-label={`${t("tags.excludeTags")}: ${tag.name}`}
                    aria-pressed={excluded}
                    onClick={() => toggleTag(tag.id, "exclude")}
                  >
                    <Ban />
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-medium text-foreground">
          {t("rating.label")}
        </h3>
        <div className="flex items-center gap-2">
          <Select
            value={String(query.ratingMin)}
            onValueChange={(value) => {
              const ratingMin = Number(value);
              onChange({
                ratingMin,
                ratingMax: Math.max(ratingMin, query.ratingMax),
              });
            }}
          >
            <SelectTrigger size="sm" className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4, 5].map((rating) => (
                <SelectItem key={rating} value={String(rating)}>
                  {rating}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            {t("rating.range")}
          </span>
          <Select
            value={String(query.ratingMax)}
            onValueChange={(value) => {
              const ratingMax = Number(value);
              onChange({
                ratingMin: Math.min(ratingMax, query.ratingMin),
                ratingMax,
              });
            }}
          >
            <SelectTrigger size="sm" className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4, 5].map((rating) => (
                <SelectItem key={rating} value={String(rating)}>
                  {rating}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {!publicMode && (
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-foreground">
            {t("publicStatus.label")}
          </h3>
          <Select
            value={query.isPublic}
            onValueChange={(value) =>
              onChange({ isPublic: value as PublicStatusFilter })
            }
          >
            <SelectTrigger size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("publicStatus.all")}</SelectItem>
              <SelectItem value="public">{t("publicStatus.public")}</SelectItem>
              <SelectItem value="private">
                {t("publicStatus.private")}
              </SelectItem>
            </SelectContent>
          </Select>
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-xs font-medium text-foreground">
          {t("sort.label")}
        </h3>
        <Select
          value={`${query.sortBy}:${query.sortOrder}`}
          onValueChange={(value) => {
            const [sortBy, sortOrder] = value.split(":") as [
              WorkSortBy,
              WorkSortOrder,
            ];
            onChange({ sortBy, sortOrder });
          }}
        >
          <SelectTrigger size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                <span className="inline-flex items-center gap-2">
                  {option.label}
                  {option.ascending ? (
                    <ArrowUp className="h-3 w-3" />
                  ) : (
                    <ArrowDown className="h-3 w-3" />
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </section>
    </aside>
  );
}
