import { useEffect, useState } from "react";
import { Globe2, ImagePlus, PanelLeftClose, PanelLeftOpen, Search, Upload } from "lucide-react";
import { useCycleTheme } from "@/hooks/useCycleTheme";
import { useTranslation } from "react-i18next";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ActivityBar } from "@/components/workspace/ActivityBar";
import { ResourceSidebar } from "@/components/workspace/ResourceSidebar";
import { EditorTabs } from "@/components/workspace/EditorTabs";
import { CommandPalette } from "@/components/workspace/CommandPalette";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { useSystemStore, useWorkspaceStore } from "@/stores";

const sortTranslationKeys: Record<string, string> = {
  "created_at:desc": "createdAtDesc",
  "created_at:asc": "createdAtAsc",
  "updated_at:desc": "updatedAtDesc",
  "updated_at:asc": "updatedAtAsc",
  "rating:desc": "ratingDesc",
  "rating:asc": "ratingAsc",
  "title:desc": "titleDesc",
  "title:asc": "titleAsc",
};

export function WorkspaceShell() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { resolvedTheme, ThemeIcon, toggleTheme, toggleLabel } = useCycleTheme();
  const { status } = useSystemStatus();
  const settings = useSystemStore((state) => state.settings);
  const sidebarOpen = useWorkspaceStore((state) => state.sidebarOpen);
  const setSidebarOpen = useWorkspaceStore((state) => state.setSidebarOpen);
  const openWorks = useWorkspaceStore((state) => state.openWorks);
  const browserStatus = useWorkspaceStore((state) => state.browserStatus);
  const ensureWork = useWorkspaceStore((state) => state.ensureWork);
  const setLastBrowserPath = useWorkspaceStore((state) => state.setLastBrowserPath);
  const [commandOpen, setCommandOpen] = useState(false);
  const siteTitle = settings?.site_title || status?.site_title || "Illust Nest";
  const sortKey = browserStatus ? `${browserStatus.sortBy}:${browserStatus.sortOrder}` : "";
  const sortLabel = browserStatus
    ? sortTranslationKeys[sortKey]
      ? `${t(`works.sortOptions.${sortTranslationKeys[sortKey]}`)} ${browserStatus.sortOrder === "desc" ? "↓" : "↑"}`
      : sortKey
    : "";

  useEffect(() => {
    const match = location.pathname.match(/^\/works\/(\d+)(?:\/preview)?\/?$/);
    if (match) ensureWork(Number(match[1]));
    else if (location.pathname !== "/works/create") setLastBrowserPath(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search, ensureWork, setLastBrowserPath]);

  useEffect(() => { document.title = siteTitle; }, [siteTitle]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.key.toLowerCase() === "k") { event.preventDefault(); setCommandOpen((value) => !value); }
      if (event.key.toLowerCase() === "b") { event.preventDefault(); setSidebarOpen(!useWorkspaceStore.getState().sidebarOpen); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setSidebarOpen]);

  return <TooltipProvider delayDuration={350}>
    <div className="flex h-full min-w-[760px] flex-col bg-background text-foreground">
      <header className="flex h-12 shrink-0 items-center border-b bg-panel px-3">
        <Link to="/" className="flex shrink-0 items-center gap-2 rounded px-1" aria-label={siteTitle}>
          <img src="/logo.png" alt="" className="size-7 rounded-md object-cover" />
          <span className="text-sm font-semibold tracking-tight">{siteTitle}</span>
          <span className="rounded border px-1.5 py-0.5 text-[8px] tracking-[0.12em] text-muted-foreground max-xl:hidden">WORKSPACE</span>
        </Link>
        <div className="mx-3 h-5 w-px bg-border" />
        <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label={t("workspace.toggleSidebar")}>{sidebarOpen ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />}</Button></TooltipTrigger><TooltipContent>{t("workspace.toggleSidebar")} <kbd>Ctrl B</kbd></TooltipContent></Tooltip>
        <button onClick={() => setCommandOpen(true)} className="mx-auto flex h-8 w-[min(380px,34vw)] items-center rounded-md border bg-background/70 px-3 text-left text-xs text-muted-foreground shadow-sm hover:border-muted-foreground/40">
          <Search className="mr-2 size-3.5" /><span className="truncate">{t("workspace.commandPlaceholder")}</span><kbd className="ml-auto rounded border bg-muted px-1.5 py-0.5 text-[9px]">Ctrl K</kbd>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {status?.public_gallery_enabled && <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="size-8 text-muted-foreground" asChild><Link to="/public/works" aria-label={t("workspace.publicGallery")}><Globe2 className="size-4" /></Link></Button></TooltipTrigger><TooltipContent>{t("workspace.publicGallery")}</TooltipContent></Tooltip>}
          <Button size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={() => navigate("/works/create")}><ImagePlus className="size-3.5" />{t("works.newWork")}</Button>
          <Button size="sm" variant="outline" className="mr-1 h-8 gap-1.5 px-3 text-xs" onClick={() => navigate("/imports/new")}><Upload className="size-3.5" />{t("workspace.import")}</Button>
          <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="size-8 text-muted-foreground" onClick={toggleTheme} aria-label={toggleLabel}><ThemeIcon className="size-4" /></Button></TooltipTrigger><TooltipContent>{toggleLabel}</TooltipContent></Tooltip>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <ActivityBar />
        {sidebarOpen && <ResourceSidebar />}
        <main className="flex min-w-0 flex-1 flex-col bg-workspace">
          <EditorTabs />
          <div className="min-h-0 flex-1 overflow-auto"><Outlet /></div>
        </main>
      </div>
      <footer className="flex h-6 shrink-0 items-center whitespace-nowrap border-t bg-panel px-3 text-[10px] text-muted-foreground">
        <span className="truncate">{siteTitle}</span><span className="mx-2">·</span>
        {browserStatus ? (
          <>
            <span>{t("works.workspace.loaded", { loaded: browserStatus.loaded, total: browserStatus.total })}</span>
            {browserStatus.selected !== null && <span className="ml-3">{t("common.selected", { count: browserStatus.selected })}</span>}
            {browserStatus.loadingMore && <span className="ml-3">{t("app.loading")}</span>}
          </>
        ) : (
          <span>{t("workspace.openWorkCount", { count: openWorks.length })}</span>
        )}
        <span className="ml-auto capitalize">{browserStatus && <>{sortLabel}<span className="mx-2">·</span></>}{resolvedTheme || "system"}</span>
      </footer>
    </div>
    <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
  </TooltipProvider>;
}
