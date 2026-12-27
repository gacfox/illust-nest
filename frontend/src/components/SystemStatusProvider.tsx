import { useCallback, useEffect, useMemo, useState } from "react";
import { systemService } from "@/services";
import { useSystemStore } from "@/stores";
import type { SystemStatus } from "@/types/api";
import { SystemStatusContext } from "@/hooks/useSystemStatus";

export function SystemStatusProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const settings = useSystemStore((state) => state.settings);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await systemService.getStatus();
      if (response.data.code !== 0) throw new Error(response.data.message);
      setStatus(response.data.data);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "System status unavailable");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!settings) return;
    setStatus((current) => current ? {
      ...current,
      site_title: settings.site_title,
      public_gallery_enabled: settings.public_gallery_enabled,
      api_docs_enabled: settings.api_docs_enabled,
    } : current);
  }, [settings]);

  const value = useMemo(() => ({ status, loading, error, refresh }), [status, loading, error, refresh]);
  return <SystemStatusContext.Provider value={value}>{children}</SystemStatusContext.Provider>;
}
