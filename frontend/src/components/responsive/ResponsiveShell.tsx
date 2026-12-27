import { lazy, Suspense } from "react";
import { Outlet } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { PublicShell } from "@/components/PublicShell";
import { useMediaQuery } from "@/components/responsive/useMediaQuery";

const MobileShell = lazy(() => import("@/components/mobile/MobileShell"));

export function ResponsiveShell({ publicMode = false, children }: { publicMode?: boolean; children?: React.ReactNode }) {
  const { t } = useTranslation();
  const isMobile = useMediaQuery();
  if (isMobile) {
    return <Suspense fallback={<div className="flex h-full items-center justify-center text-sm text-muted-foreground">{t("app.loading")}</div>}>
      <MobileShell publicMode={publicMode}>{children}</MobileShell>
    </Suspense>;
  }
  return publicMode ? <PublicShell>{children ?? <Outlet />}</PublicShell> : <WorkspaceShell />;
}

export function ResponsivePage({ mobile, children }: { mobile: React.ReactElement; children: React.ReactElement }) {
  const { t } = useTranslation();
  const isMobile = useMediaQuery();
  return isMobile
    ? <Suspense fallback={<div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">{t("app.loading")}</div>}>{mobile}</Suspense>
    : children;
}
