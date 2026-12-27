import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { authService } from "@/services";
import { useAuthStore } from "@/stores";

export function RequireAuth({ children }: { children: React.ReactElement }) {
  const { t } = useTranslation();
  const location = useLocation();
  const token = useAuthStore((state) => state.token);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const setUser = useAuthStore((state) => state.setUser);
  const [checking, setChecking] = useState(Boolean(token));

  useEffect(() => {
    let active = true;
    if (!token) { setChecking(false); return; }
    setChecking(true);
    void authService.me().then((response) => {
      if (active && response.data.code === 0) setUser(response.data.data);
    }).catch(() => undefined).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [token, setUser]);

  if (!isAuthenticated || !token) return <Navigate to={`/login?from=${encodeURIComponent(`${location.pathname}${location.search}`)}`} state={{ from: location }} replace />;
  if (checking) return <div className="flex h-full items-center justify-center bg-background text-sm text-muted-foreground">{t("app.loading")}</div>;
  return children;
}
