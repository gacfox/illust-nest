import api from "@/services/api";
import type {
  ApiResponse,
  Work,
  UpdateWorkRequest,
  WorkListParams,
  WorkPagedResult,
  Image,
  CheckDuplicateImagesRequest,
  CheckDuplicateImagesResponse,
  ImageExifInfo,
  AIImageMetadata,
} from "@/types/api";

export const workService = {
  list: (params?: WorkListParams) =>
    api.get<ApiResponse<WorkPagedResult>>("/api/works", { params }),

  listPublic: (params?: WorkListParams) =>
    api.get<ApiResponse<WorkPagedResult>>("/api/public/works", { params }),

  create: (data: FormData) =>
    api.post<ApiResponse<Work>>("/api/works", data, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    }),

  get: (id: number) => api.get<ApiResponse<Work>>(`/api/works/${id}`),

  getPublic: (id: number) =>
    api.get<ApiResponse<Work>>(`/api/public/works/${id}`),

  update: (id: number, data: UpdateWorkRequest) =>
    api.put<ApiResponse<Work>>(`/api/works/${id}`, data),

  delete: (id: number) => api.delete<ApiResponse<void>>(`/api/works/${id}`),

  batchDelete: (ids: number[]) =>
    api.delete<ApiResponse<{ deleted_count: number }>>("/api/works/batch", {
      data: { ids },
    }),

  batchUpdatePublic: (ids: number[], isPublic: boolean) =>
    api.put<ApiResponse<{ updated_count: number }>>("/api/works/batch/public", {
      ids,
      is_public: isPublic,
    }),

  addImages: (id: number, formData: FormData) =>
    api.post<ApiResponse<{ images: Image[] }>>(
      `/api/works/${id}/images`,
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      },
    ),

  deleteImage: (id: number, imageId: number) =>
    api.delete<ApiResponse<void>>(`/api/works/${id}/images/${imageId}`),

  updateImageOrder: (id: number, imageIds: number[]) =>
    api.put<ApiResponse<void>>(`/api/works/${id}/images/order`, {
      image_ids: imageIds,
    }),

  updateImageAIMetadata: (
    id: number,
    imageId: number,
    aiMetadata: AIImageMetadata | null,
  ) =>
    api.put<ApiResponse<void>>(
      `/api/works/${id}/images/${imageId}/ai-metadata`,
      {
        ai_metadata: aiMetadata,
      },
    ),

  exportImages: () =>
    api.get("/api/works/export/images", {
      responseType: "blob",
      timeout: 300000,
    }),

  downloadImages: (id: number, imageId?: number) =>
    api.get<Blob>(`/api/works/${id}/download`, {
      params: typeof imageId === "number" ? { image_id: imageId } : undefined,
      responseType: "blob",
      timeout: 300000,
    }),

  checkDuplicateImages: (data: CheckDuplicateImagesRequest) =>
    api.post<ApiResponse<CheckDuplicateImagesResponse>>(
      "/api/works/images/duplicates",
      data,
    ),

  getImageExif: (id: number, imageId: number) =>
    api.get<ApiResponse<ImageExifInfo>>(
      `/api/works/${id}/images/${imageId}/exif`,
    ),

  getPublicImageExif: (id: number, imageId: number) =>
    api.get<ApiResponse<ImageExifInfo>>(
      `/api/public/works/${id}/images/${imageId}/exif`,
    ),
};

export const imageService = {
  getOriginal: (path: string) => {
    const normalized = normalizeImagePath(path, ["uploads/originals/"]);
    return `/api/images/originals${normalized}`;
  },

  getThumbnail: (path: string) => {
    const normalized = normalizeImagePath(path, ["uploads/thumbnails/"]);
    return `/api/images/thumbnails${normalized}`;
  },
  getTranscoded: (path: string) => {
    const normalized = normalizeImagePath(path, ["uploads/transcoded/"]);
    return `/api/images/transcoded${normalized}`;
  },
  fetchOriginal: (path: string) =>
    api.get(imageService.getOriginal(path), { responseType: "blob" }),
  fetchTranscoded: (path: string) =>
    api.get(imageService.getTranscoded(path), { responseType: "blob" }),
  fetchThumbnail: (path: string) =>
    api.get(imageService.getThumbnail(path), { responseType: "blob" }),
  getPublicOriginal: (path: string) => {
    const normalized = normalizeImagePath(path, ["uploads/originals/"]);
    return `/api/public/images/originals${normalized}`;
  },
  getPublicThumbnail: (path: string) => {
    const normalized = normalizeImagePath(path, ["uploads/thumbnails/"]);
    return `/api/public/images/thumbnails${normalized}`;
  },
  getPublicTranscoded: (path: string) => {
    const normalized = normalizeImagePath(path, ["uploads/transcoded/"]);
    return `/api/public/images/transcoded${normalized}`;
  },
  fetchPublicOriginal: (path: string) =>
    api.get(imageService.getPublicOriginal(path), { responseType: "blob" }),
  fetchPublicTranscoded: (path: string) =>
    api.get(imageService.getPublicTranscoded(path), { responseType: "blob" }),
  fetchPublicThumbnail: (path: string) =>
    api.get(imageService.getPublicThumbnail(path), { responseType: "blob" }),
};

function normalizeImagePath(path: string, prefixes: string[]) {
  if (!path) return "";
  let cleaned = path.startsWith("/") ? path.slice(1) : path;
  for (const prefix of prefixes) {
    if (cleaned.startsWith(prefix)) {
      cleaned = cleaned.slice(prefix.length);
      break;
    }
  }
  return `/${cleaned}`;
}
