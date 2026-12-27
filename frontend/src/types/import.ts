import type { Work } from "@/types/api";

export type ImportBatchStatus = "queued" | "processing" | "completed" | "partial" | "failed";
export type ImportItemStatus = "queued" | "processing" | "ready" | "failed" | "consumed";
export type ImportBatchKind = "images" | "zip";

export interface ImportBatch {
  id: number;
  kind: ImportBatchKind;
  status: ImportBatchStatus;
  original_filename: string;
  total_count: number;
  ready_count: number;
  failed_count: number;
  error?: string;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface ImportItem {
  id: number;
  batch_id: number;
  original_filename: string;
  storage_path: string;
  thumbnail_path: string;
  transcoded_path?: string;
  image_hash: string;
  file_size: number;
  width: number;
  height: number;
  status: ImportItemStatus;
  error?: string;
  sort_order: number;
  consumed_work_id?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ImportListResult {
  items: ImportItem[];
  batches: ImportBatch[];
}

export interface ImportSummary {
  ready_count: number;
  failed_count: number;
  processing_count: number;
}

export interface CreateWorkFromImportRequest {
  title: string;
  description?: string;
  rating?: number;
  is_public?: boolean;
  tag_ids?: number[];
  item_ids: number[];
}

export type CreateWorkFromImportResponse = Work;
