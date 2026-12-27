import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useSystemStatus } from "@/hooks/useSystemStatus";

export function PublicShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { status } = useSystemStatus();
  const location = useLocation();
  const isGallery = location.pathname === "/public/works";
  const siteTitle = status?.site_title || "Illust Nest";
  useEffect(() => { document.title = `${t("workspace.publicGallery")} · ${siteTitle}`; }, [siteTitle, t]);
  return <div className="h-full overflow-y-auto bg-background text-foreground">
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className={`mx-auto flex h-12 items-center justify-between px-4 sm:px-6 lg:px-8 ${isGallery ? "max-w-[1440px]" : "max-w-[1600px]"}`}>
        <Link to="/public/works" className="flex items-center gap-2"><img src="/logo.png" alt="" className="size-7 rounded-md object-contain" /><span className="text-sm font-semibold">{siteTitle}</span></Link>
        <span className="text-xs text-muted-foreground">{t("workspace.publicGallery")}</span>
      </div>
    </header>
    <main className={`mx-auto min-h-[calc(100vh-3rem)] ${isGallery ? "max-w-[1440px] px-4 sm:px-6 lg:px-8" : "max-w-[1600px]"}`}>{children}</main>
  </div>;
}
