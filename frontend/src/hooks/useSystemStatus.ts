import { createContext, useContext } from "react";
import type { SystemStatus } from "@/types/api";

export interface SystemStatusContextValue {
  status: SystemStatus | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export const SystemStatusContext = createContext<SystemStatusContextValue | null>(null);

export function useSystemStatus(): SystemStatusContextValue {
  const value = useContext(SystemStatusContext);
  if (!value) throw new Error("useSystemStatus must be used inside SystemStatusProvider");
  return value;
}
