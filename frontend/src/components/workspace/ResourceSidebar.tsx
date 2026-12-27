import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Clock3, FolderOpen, Globe2, Images, Inbox, Plus, Search, Star, Tags } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation } from "react-router-dom";
import { collectionService, importService, tagService } from "@/services";
import type { Collection, Tag } from "@/types/api";
import type { ImportSummary } from "@/types/import";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface SidebarLinkProps { to: string; icon?: React.ReactNode; label: string; count?: number; end?: boolean }
function SidebarLink({ to, icon, label, count, end }: SidebarLinkProps) {
  const location = useLocation();
  const queryActive = to.includes("?") && `${location.pathname}${location.search}` === to;
  return <NavLink to={to} end={end} className={({ isActive }) => cn("flex h-8 items-center gap-2 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground", ((isActive && !to.includes("?")) || queryActive) && "bg-accent text-foreground")}>
    {icon}<span className="min-w-0 flex-1 truncate">{label}</span>{count !== undefined && <span className="text-[10px] tabular-nums text-muted-foreground">{count}</span>}
  </NavLink>;
}

export function ResourceSidebar() {
  const { t } = useTranslation();
  const location = useLocation();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [query, setQuery] = useState("");
  const [resourceVersion, setResourceVersion] = useState(0);
  const [importSummary, setImportSummary] = useState<ImportSummary>({ ready_count: 0, failed_count: 0, processing_count: 0 });
  const section = location.pathname.split("/")[1] || "works";

  useEffect(() => {
    let timer = 0;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setResourceVersion((version) => version + 1), 150);
    };
    window.addEventListener("workspace:resources-changed", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("workspace:resources-changed", refresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void collectionService.getTree().then((res) => {
      if (!active || res.data.code !== 0) return;
      const data = res.data.data as unknown as Collection[] | { items?: Collection[] };
      setCollections(Array.isArray(data) ? data : data.items || []);
    }).catch(() => undefined);
    void tagService.list({ include_count: true }).then((res) => {
      if (!active || res.data.code !== 0) return;
      const data = res.data.data as unknown as Tag[] | { items?: Tag[] };
      setTags(Array.isArray(data) ? data : data.items || []);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [location.pathname, resourceVersion]);

  useEffect(() => {
    let active = true;
    const loadSummary = () => {
      void importService.summary().then((res) => {
        if (active && res.data.code === 0) setImportSummary(res.data.data);
      }).catch(() => undefined);
    };
    loadSummary();
    const timer = importSummary.processing_count > 0 ? window.setInterval(loadSummary, 3000) : undefined;
    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [location.pathname, resourceVersion, importSummary.processing_count]);

  const normalized = query.trim().toLowerCase();
  const visibleCollections = useMemo(() => collections.filter((item) => item.name.toLowerCase().includes(normalized)), [collections, normalized]);
  const visibleTags = useMemo(() => tags.filter((item) => item.name.toLowerCase().includes(normalized)).slice(0, 12), [tags, normalized]);
  const isSettings = section === "settings";

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r bg-panel md:flex" aria-label={t("workspace.resourceSidebar")}>
      <div className="flex h-10 shrink-0 items-center justify-between border-b px-3">
        <span className="text-xs font-medium">{isSettings ? t("nav.settings") : t("workspace.resourceExplorer")}</span>
        {section === "collections" && <NavLink to="/collections?create=1" aria-label={t("collections.create")} className="text-muted-foreground hover:text-foreground"><Plus className="size-4" /></NavLink>}
        {(section === "inbox" || section === "imports") && <NavLink to="/imports/new" aria-label={t("workspace.import")} className="text-muted-foreground hover:text-foreground"><Plus className="size-4" /></NavLink>}
      </div>
      {!isSettings && <div className="relative border-b p-2">
        <Search className="absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("workspace.filterNavigation")} className="h-8 border-0 bg-background pl-7 text-xs shadow-none" />
      </div>}
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-2">
        {(section === "works" || section === "imports") && <>
          <div className="px-2 pb-1 pt-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{t("workspace.smartFilters")}</div>
          <SidebarLink to="/" end icon={<Images className="size-3.5" />} label={t("workspace.allWorks")} />
          <SidebarLink to="/?sort=created_at&order=desc" icon={<Clock3 className="size-3.5" />} label={t("workspace.recentImports")} />
          <SidebarLink to="/?rating_min=5&rating_max=5" icon={<Star className="size-3.5" />} label={t("workspace.highRated")} />
          <SidebarLink to="/?public=public" icon={<Globe2 className="size-3.5" />} label={t("workspace.publicWorks")} />
          <SidebarLink to="/inbox" icon={<Inbox className="size-3.5" />} label={t("workspace.inbox")} count={importSummary.ready_count} />
          <div className="mt-3 flex items-center justify-between px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground"><span>{t("nav.collections")}</span><NavLink to="/collections"><ChevronRight className="size-3.5" /></NavLink></div>
          {visibleCollections.slice(0, 8).map((item) => <SidebarLink key={item.id} to={`/collections/${item.id}/works`} icon={<FolderOpen className="size-3.5" />} label={item.name} count={item.work_count} />)}
          <div className="mt-3 px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{t("workspace.commonTags")}</div>
          <div className="flex flex-wrap gap-1 p-1">{visibleTags.slice(0, 8).map((tag) => <NavLink key={tag.id} to={`/?include=${tag.id}`} className="rounded border bg-background px-1.5 py-1 text-[10px] text-muted-foreground hover:text-foreground">#{tag.name}</NavLink>)}</div>
        </>}
        {section === "inbox" && <>
          <SidebarLink to="/inbox" end icon={<Inbox className="size-3.5" />} label={t("workspace.inboxReady")} count={importSummary.ready_count} />
          <SidebarLink to="/inbox?tab=failed" label={t("workspace.inboxFailed")} count={importSummary.failed_count} />
          <SidebarLink to="/inbox?tab=batches" label={t("workspace.inboxBatches")} />
        </>}
        {section === "collections" && <>
          <SidebarLink to="/collections" icon={<FolderOpen className="size-3.5" />} label={t("workspace.allCollections")} />
          {visibleCollections.map((item) => <SidebarLink key={item.id} to={`/collections/${item.id}/works`} label={item.name} count={item.work_count} />)}
        </>}
        {section === "tags" && <>
          <SidebarLink to="/tags" icon={<Tags className="size-3.5" />} label={t("workspace.manageTags")} />
          {visibleTags.map((tag) => <SidebarLink key={tag.id} to={`/?include=${tag.id}`} label={`#${tag.name}`} count={tag.work_count} />)}
        </>}
        {section === "statistics" && <>
          <SidebarLink to="/statistics" label={t("workspace.overview")} />
          <SidebarLink to="/statistics#duplicates" label={t("workspace.duplicateImages")} />
        </>}
        {isSettings && <nav className="space-y-1">
          {[["settings-general", "workspace.settingsGeneral"], ["settings-appearance", "workspace.settingsAppearance"], ["settings-imagemagick", "workspace.settingsStorage"], ["settings-export", "export.title"], ["api-keys", "workspace.settingsAPI"], ["settings-security", "workspace.settingsSecurity"]].map(([id, key]) => <a key={id} href={`#${id}`} className="flex h-8 items-center rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">{t(key)}</a>)}
        </nav>}
      </div>
      <div className="border-t p-3 text-[10px] text-muted-foreground">
        <div className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-foreground/50" /><span className="truncate">{t("workspace.desktopWorkspace")}</span></div>
      </div>
    </aside>
  );
}
