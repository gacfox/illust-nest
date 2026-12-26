import api from "@/services/api";
import type {
  ApiResponse,
  APIKey,
  CreateAPIKeyRequest,
  CreateAPIKeyResponse,
} from "@/types/api";

export const apiKeyService = {
  list: () => api.get<ApiResponse<{ items: APIKey[] }>>("/api/api-keys"),

  create: (data: CreateAPIKeyRequest) =>
    api.post<ApiResponse<CreateAPIKeyResponse>>("/api/api-keys", data),

  revoke: (id: number) => api.delete<ApiResponse<void>>(`/api/api-keys/${id}`),
};
