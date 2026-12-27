import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { workService } from "@/services";
import type { Work, WorkListParams } from "@/types/api";

const PAGE_SIZE = 24;

export type PublicStatusFilter = "all" | "public" | "private";
export type WorkSortBy = "created_at" | "updated_at" | "rating" | "title";
export type WorkSortOrder = "asc" | "desc";

export interface WorksQuery {
  keyword: string;
  includedTagIds: number[];
  excludedTagIds: number[];
  ratingMin: number;
  ratingMax: number;
  isPublic: PublicStatusFilter;
  sortBy: WorkSortBy;
  sortOrder: WorkSortOrder;
}

export type WorksQueryPatch = Partial<WorksQuery>;

interface ParsedWorksQuery extends WorksQuery {
  key: string;
}

const DEFAULT_QUERY: WorksQuery = {
  keyword: "",
  includedTagIds: [],
  excludedTagIds: [],
  ratingMin: 0,
  ratingMax: 5,
  isPublic: "all",
  sortBy: "created_at",
  sortOrder: "desc",
};

const sortFields: WorkSortBy[] = [
  "created_at",
  "updated_at",
  "rating",
  "title",
];

function parseTagIds(value: string | null): number[] {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(",")
        .map((item) => Number(item))
        .filter((item) => Number.isInteger(item) && item > 0),
    ),
  );
}

function parseRating(value: string | null, fallback: number): number {
  if (value === null || value.trim() === "") return fallback;
  const rating = Number(value);
  return Number.isInteger(rating) && rating >= 0 && rating <= 5
    ? rating
    : fallback;
}

function parseQuery(searchParams: URLSearchParams): ParsedWorksQuery {
  const publicValue = searchParams.get("public");
  const sortByValue = searchParams.get("sort") as WorkSortBy | null;
  const sortOrderValue = searchParams.get("order");
  const ratingMin = parseRating(searchParams.get("rating_min"), 0);
  const ratingMax = parseRating(searchParams.get("rating_max"), 5);

  const query: WorksQuery = {
    keyword: searchParams.get("q")?.trim() ?? "",
    includedTagIds: parseTagIds(searchParams.get("include")),
    excludedTagIds: parseTagIds(searchParams.get("exclude")),
    ratingMin: Math.min(ratingMin, ratingMax),
    ratingMax: Math.max(ratingMin, ratingMax),
    isPublic:
      publicValue === "public" || publicValue === "private"
        ? publicValue
        : "all",
    sortBy:
      sortByValue && sortFields.includes(sortByValue)
        ? sortByValue
        : "created_at",
    sortOrder: sortOrderValue === "asc" ? "asc" : "desc",
  };

  return { ...query, key: serializeQuery(query) };
}

function serializeQuery(query: WorksQuery): string {
  return JSON.stringify([
    query.keyword,
    [...query.includedTagIds].sort((a, b) => a - b),
    [...query.excludedTagIds].sort((a, b) => a - b),
    query.ratingMin,
    query.ratingMax,
    query.isPublic,
    query.sortBy,
    query.sortOrder,
  ]);
}

function setOrDelete(
  params: URLSearchParams,
  key: string,
  value: string,
  defaultValue = "",
) {
  if (!value || value === defaultValue) {
    params.delete(key);
  } else {
    params.set(key, value);
  }
}

function createSearchParams(
  current: URLSearchParams,
  patch: WorksQueryPatch,
): URLSearchParams {
  const query = { ...parseQuery(current), ...patch };
  const next = new URLSearchParams(current);

  setOrDelete(next, "q", query.keyword.trim());
  setOrDelete(next, "include", query.includedTagIds.join(","));
  setOrDelete(next, "exclude", query.excludedTagIds.join(","));
  setOrDelete(next, "rating_min", String(query.ratingMin), "0");
  setOrDelete(next, "rating_max", String(query.ratingMax), "5");
  setOrDelete(next, "public", query.isPublic, "all");
  setOrDelete(next, "sort", query.sortBy, "created_at");
  setOrDelete(next, "order", query.sortOrder, "desc");
  return next;
}

function toListParams(
  query: WorksQuery,
  page: number,
  publicMode: boolean,
): WorkListParams {
  return {
    page,
    page_size: PAGE_SIZE,
    keyword: query.keyword || undefined,
    include_tag_ids:
      query.includedTagIds.length > 0
        ? query.includedTagIds.join(",")
        : undefined,
    exclude_tag_ids:
      query.excludedTagIds.length > 0
        ? query.excludedTagIds.join(",")
        : undefined,
    rating_min: query.ratingMin,
    rating_max: query.ratingMax,
    is_public: publicMode
      ? undefined
      : query.isPublic === "all"
        ? undefined
        : query.isPublic === "public",
    sort_by: query.sortBy,
    sort_order: query.sortOrder,
  };
}

export function useWorksQuery(publicMode = false) {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchString = searchParams.toString();
  const parsedQuery = useMemo(() => parseQuery(searchParams), [searchString]);
  const query = useMemo<WorksQuery>(
    () => ({
      keyword: parsedQuery.keyword,
      includedTagIds: parsedQuery.includedTagIds,
      excludedTagIds: parsedQuery.excludedTagIds,
      ratingMin: parsedQuery.ratingMin,
      ratingMax: parsedQuery.ratingMax,
      isPublic: parsedQuery.isPublic,
      sortBy: parsedQuery.sortBy,
      sortOrder: parsedQuery.sortOrder,
    }),
    [parsedQuery.key],
  );
  const queryKey = parsedQuery.key;

  const [works, setWorks] = useState<Work[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [refreshIndex, setRefreshIndex] = useState(0);
  const generationRef = useRef(0);
  const inFlightRef = useRef(new Set<string>());

  const updateQuery = useCallback(
    (patch: WorksQueryPatch) => {
      setSearchParams(
        (current) => createSearchParams(current, patch),
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const resetQuery = useCallback(() => {
    setSearchParams(
      (current) => createSearchParams(current, DEFAULT_QUERY),
      { replace: true },
    );
  }, [setSearchParams]);

  const fetchPage = useCallback(
    async (
      pageNumber: number,
      append: boolean,
      snapshot: WorksQuery,
      generation: number,
    ) => {
      const requestKey = `${generation}:${pageNumber}`;
      if (inFlightRef.current.has(requestKey)) return;
      inFlightRef.current.add(requestKey);

      if (generation === generationRef.current) {
        setHasError(false);
        if (append) {
          setLoadingMore(true);
        } else {
          setLoading(true);
        }
      }

      try {
        const response = publicMode
          ? await workService.listPublic(
              toListParams(snapshot, pageNumber, true),
            )
          : await workService.list(
              toListParams(snapshot, pageNumber, false),
            );

        if (generation !== generationRef.current) return;
        if (response.data.code !== 0) {
          setHasError(true);
          setHasMore(false);
          if (!append) {
            setWorks([]);
            setTotal(0);
          }
          return;
        }

        const payload = response.data.data;
        const items = payload?.items ?? [];
        const nextTotal = payload?.total ?? 0;
        const pageSize = payload?.page_size || PAGE_SIZE;
        const totalPages =
          payload?.total_pages ?? Math.ceil(nextTotal / pageSize);

        setWorks((current) => {
          if (!append) return items;
          const loadedIds = new Set(current.map((work) => work.id));
          return [
            ...current,
            ...items.filter((work) => !loadedIds.has(work.id)),
          ];
        });
        setTotal(nextTotal);
        setPage(payload?.page || pageNumber);
        setHasMore(pageNumber < totalPages && items.length > 0);
      } catch (error) {
        if (generation !== generationRef.current) return;
        console.error("Failed to load works", error);
        setHasError(true);
        setHasMore(false);
        if (!append) {
          setWorks([]);
          setTotal(0);
        }
      } finally {
        inFlightRef.current.delete(requestKey);
        if (generation === generationRef.current) {
          if (append) {
            setLoadingMore(false);
          } else {
            setLoading(false);
          }
        }
      }
    },
    [publicMode],
  );

  useEffect(() => {
    const generation = ++generationRef.current;
    inFlightRef.current.clear();
    setWorks([]);
    setTotal(0);
    setPage(0);
    setHasMore(false);
    setHasError(false);
    setLoading(true);
    setLoadingMore(false);
    void fetchPage(1, false, query, generation);

    return () => {
      if (generationRef.current === generation) {
        generationRef.current += 1;
      }
    };
  }, [queryKey, refreshIndex, fetchPage]);

  const loadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore || page < 1) return;
    void fetchPage(page + 1, true, query, generationRef.current);
  }, [fetchPage, hasMore, loading, loadingMore, page, query]);

  const refresh = useCallback(() => {
    setRefreshIndex((current) => current + 1);
  }, []);

  return {
    works,
    total,
    loading,
    loadingMore,
    hasMore,
    hasError,
    query,
    queryKey,
    updateQuery,
    resetQuery,
    loadMore,
    refresh,
  };
}
