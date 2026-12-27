import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface WorkTab {
  id: number;
  title: string;
}

export interface BrowserStatus {
  owner: string;
  loaded: number;
  total: number;
  selected: number | null;
  sortBy: string;
  sortOrder: string;
  loadingMore: boolean;
}

interface WorkspaceState {
  sidebarOpen: boolean;
  openWorks: WorkTab[];
  lastBrowserPath: string;
  density: "comfortable" | "compact";
  viewMode: "grid" | "list";
  browserStatus: BrowserStatus | null;
  setBrowserStatus: (status: BrowserStatus) => void;
  clearBrowserStatus: (owner: string) => void;
  setSidebarOpen: (open: boolean) => void;
  ensureWork: (id: number, title?: string) => void;
  removeWork: (id: number) => void;
  setLastBrowserPath: (path: string) => void;
  setDensity: (density: "comfortable" | "compact") => void;
  setViewMode: (viewMode: "grid" | "list") => void;
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set) => ({
      sidebarOpen: localStorage.getItem("sidebar_collapsed") !== "true",
      openWorks: [],
      lastBrowserPath: "/",
      density: "comfortable",
      viewMode: "grid",
      browserStatus: null,
      setBrowserStatus: (browserStatus) => set({ browserStatus }),
      clearBrowserStatus: (owner) =>
        set((state) => state.browserStatus?.owner === owner ? { browserStatus: null } : state),
      setSidebarOpen: (sidebarOpen) => {
        localStorage.setItem("sidebar_collapsed", String(!sidebarOpen));
        set({ sidebarOpen });
      },
      ensureWork: (id, title) =>
        set((state) => {
          const index = state.openWorks.findIndex((work) => work.id === id);
          if (index < 0) {
            return { openWorks: [...state.openWorks, { id, title: title || `#${id}` }] };
          }
          if (!title || state.openWorks[index].title === title) return state;
          const openWorks = [...state.openWorks];
          openWorks[index] = { ...openWorks[index], title };
          return { openWorks };
        }),
      removeWork: (id) =>
        set((state) => ({ openWorks: state.openWorks.filter((work) => work.id !== id) })),
      setLastBrowserPath: (lastBrowserPath) => set({ lastBrowserPath }),
      setDensity: (density) => set({ density }),
      setViewMode: (viewMode) => set({ viewMode }),
    }),
    {
      name: "workspace-storage",
      partialize: (state) => ({
        sidebarOpen: state.sidebarOpen,
        openWorks: state.openWorks,
        lastBrowserPath: state.lastBrowserPath,
        density: state.density,
        viewMode: state.viewMode,
      }),
    },
  ),
);
