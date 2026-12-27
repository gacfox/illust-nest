import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useWorkspaceStore } from "@/stores/workspace";

export function useWorkspace() {
  const navigate = useNavigate();
  const location = useLocation();
  const ensureWork = useWorkspaceStore((state) => state.ensureWork);
  const removeWork = useWorkspaceStore((state) => state.removeWork);

  const openWork = useCallback((id: number, title?: string) => {
    ensureWork(id, title);
    navigate(`/works/${id}/preview`);
  }, [ensureWork, navigate]);

  const closeWork = useCallback((id: number) => {
    const state = useWorkspaceStore.getState();
    const index = state.openWorks.findIndex((work) => work.id === id);
    const remaining = state.openWorks.filter((work) => work.id !== id);
    removeWork(id);
    const match = location.pathname.match(/^\/works\/(\d+)(?:\/preview)?\/?$/);
    if (!match || Number(match[1]) !== id) return;
    const next = remaining[Math.max(0, Math.min(index, remaining.length - 1))];
    navigate(next ? `/works/${next.id}/preview` : state.lastBrowserPath || "/");
  }, [location.pathname, navigate, removeWork]);

  return { openWork, closeWork, ensureWork };
}
