import api from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import type { ApiResponse } from "@/types/api";
import type {
  CreateWorkFromImportRequest,
  CreateWorkFromImportResponse,
  ImportBatch,
  ImportListResult,
  ImportSummary,
} from "@/types/import";

function isZip(file: File): boolean {
  return file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip";
}

export function uploadImports(
  files: File[],
  onProgress?: (loaded: number, total: number) => void,
): Promise<ImportBatch> {
  return new Promise((resolve, reject) => {
    if (files.length === 0) {
      reject(new Error("No files selected"));
      return;
    }
    const formData = new FormData();
    if (files.length === 1 && isZip(files[0])) {
      formData.append("archive", files[0]);
    } else {
      for (const file of files) formData.append("files", file);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/imports");
    xhr.timeout = 300000;
    const token = useAuthStore.getState().token;
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };
    xhr.onerror = () => reject(new Error("Upload failed"));
    xhr.ontimeout = () => reject(new Error("Upload timed out"));
    xhr.onabort = () => reject(new Error("Upload aborted"));
    xhr.onload = () => {
      if (xhr.status === 401) {
        useAuthStore.getState().clearAuth();
        window.location.assign(`/login?from=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      try {
        const response = JSON.parse(xhr.responseText) as ApiResponse<ImportBatch>;
        if (xhr.status >= 200 && xhr.status < 300 && response.code === 0) {
          onProgress?.(1, 1);
          resolve(response.data);
        } else {
          reject(new Error(response.message || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.send(formData);
  });
}

export const importService = {
  list: () => api.get<ApiResponse<ImportListResult>>("/api/imports"),
  summary: () => api.get<ApiResponse<ImportSummary>>("/api/imports/summary"),
  getBatch: (id: number) => api.get<ApiResponse<ImportBatch>>(`/api/imports/${id}`),
  retry: (id: number) => api.post<ApiResponse<ImportBatch>>(`/api/imports/${id}/retry`),
  deleteBatch: (id: number) => api.delete<ApiResponse<void>>(`/api/imports/${id}`),
  deleteItem: (id: number) => api.delete<ApiResponse<void>>(`/api/imports/items/${id}`),
  createWork: (data: CreateWorkFromImportRequest) =>
    api.post<ApiResponse<CreateWorkFromImportResponse>>("/api/works/from-import", data),
};
