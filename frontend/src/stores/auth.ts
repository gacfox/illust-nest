import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@/types/api";

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  setAuth: (user: User, token: string) => void;
  setUser: (user: User) => void;
  clearAuth: () => void;
}

function getLegacyToken(): string | null {
  try {
    const persisted = localStorage.getItem("auth-storage");
    if (persisted) {
      const state = JSON.parse(persisted) as { state?: { token?: string } };
      if (state.state?.token) return state.state.token;
    }
    return localStorage.getItem("token");
  } catch {
    return null;
  }
}

const legacyToken = getLegacyToken();
localStorage.removeItem("token");

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: legacyToken,
      isAuthenticated: Boolean(legacyToken),
      setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
      setUser: (user) => set({ user }),
      clearAuth: () => set({ user: null, token: null, isAuthenticated: false }),
    }),
    {
      name: "auth-storage",
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);
