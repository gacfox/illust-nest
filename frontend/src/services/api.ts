import axios from "axios";
import { useAuthStore } from "@/stores/auth";

const api = axios.create({
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => {
    const method = response.config.method?.toUpperCase();
    const url = response.config.url || "";
    if (method && method !== "GET" && /^\/api\/(works|tags|collections|imports)(\/|$)/.test(url)) {
      window.dispatchEvent(new CustomEvent("workspace:resources-changed"));
    }
    return response;
  },
  (error) => {
    const requestURL = error.config?.url as string | undefined;
    const isLoginRequest = requestURL?.includes("/api/auth/login");
    if (error.response?.status === 401 && !isLoginRequest) {
      useAuthStore.getState().clearAuth();
      if (!window.location.pathname.startsWith("/public/")) {
        const from = `${window.location.pathname}${window.location.search}`;
        window.location.assign(`/login?from=${encodeURIComponent(from)}`);
      }
    }
    return Promise.reject(error);
  },
);

export default api;
