import type { Image, Tag, Work } from "@/types/api";

export type WorkDetail = Work & {
  images?: Image[];
  tags?: Tag[];
};

export type DisplayVariant = "original" | "thumbnail" | "transcoded";

export interface DisplaySource {
  path: string;
  variant: DisplayVariant;
}

export interface PreviewImageMetrics {
  naturalW: number;
  naturalH: number;
  displayW: number;
  displayH: number;
}

export interface PreviewSourceState {
  from?: string;
  collectionId?: number;
  collectionName?: string;
}

export type InspectorTab = "info" | "color" | "generation";
