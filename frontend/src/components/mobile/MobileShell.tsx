import { FolderOpen, Images, Inbox, Tags, Upload, UserRound } from "lucide-react";
import { useCycleTheme } from "@/hooks/useCycleTheme";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { useSystemStore } from "@/stores";
import { cn } from "@/lib/utils";

interface MobileShellProps { publicMode?: boolean; children?: React.ReactNode }

export default function MobileShell({ publicMode = false, children }: MobileShellProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const { status } = useSystemStatus();
  const settings = useSystemStore((state) => state.settings);
  const { ThemeIcon, toggleTheme, toggleLabel } = useCycleTheme();
  const siteTitle = settings?.site_title || status?.site_title || "Illust Nest";
  const isWorkDetail = /^(?:\/public)?\/works\/\d+\/preview\/?$/.test(location.pathname);

  if (isWorkDetail) {
    return <div className="h-[100dvh] overflow-hidden bg-background">{children ?? <Outlet />}</div>;
  }

  const section = location.pathname.split("/")[1];
  const title = section === "collections" ? t("nav.collections")
    : section === "inbox" ? t("workspace.inbox")
      : section === "imports" ? t("workspace.importQuick")
    : section === "tags" ? t("nav.tags")
      : section === "statistics" ? t("nav.statistics")
        : section === "settings" ? t("nav.settings")
          : publicMode ? t("workspace.publicGallery") : t("nav.works");

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b bg-panel/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur">
        <Link to={publicMode ? "/public/works" : "/"} className="flex min-w-0 items-center gap-2">
          <img src="/logo.png" alt="" className="size-7 shrink-0 rounded-md object-cover" />
          <span className="truncate text-sm font-semibold">{siteTitle}</span>
        </Link>
        <Button asChild variant="ghost" size="icon" className="ml-auto size-8 shrink-0 text-muted-foreground"><Link to="/inbox" aria-label={t("workspace.inbox")} title={t("workspace.inbox")}><Inbox className="size-4" /></Link></Button>
        <Button asChild variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground"><Link to="/imports/new" aria-label={t("workspace.import")} title={t("workspace.import")}><Upload className="size-4" /></Link></Button>
        <span className="shrink-0 text-xs text-muted-foreground">{title}</span>
        <Button variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground" onClick={toggleTheme} aria-label={toggleLabel} title={toggleLabel}>
          <ThemeIcon className="size-4" />
        </Button>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto" style={{ paddingBottom: publicMode ? undefined : "calc(4.5rem + env(safe-area-inset-bottom))" }}>{children ?? <Outlet />}</main>
      {!publicMode && (
        <nav className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-stretch border-t bg-panel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label={t("workspace.navigation")}>
          {[
            { to: "/", label: t("nav.works"), icon: Images, key: "works" },
            { to: "/collections", label: t("nav.collections"), icon: FolderOpen, key: "collections" },
            { to: "/tags", label: t("nav.tags"), icon: Tags, key: "tags" },
            { to: "/settings", label: t("workspace.account"), icon: UserRound, key: "settings" },
          ].map(({ to, label, icon: Icon, key }) => {
            const active = key === "works" ? section === "" || section === "works" || section === "inbox" || section === "imports" : section === key;
            return <NavLink key={key} to={to} className={cn("flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10px] text-muted-foreground", active && "text-foreground")}>
              <Icon className="size-5" /><span className="max-w-full truncate px-1">{label}</span>
            </NavLink>;
          })}
        </nav>
      )}
    </div>
  );
}
