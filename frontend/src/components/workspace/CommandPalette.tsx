import { useEffect, useMemo, useRef, useState } from "react";
import { FileImage, FolderOpen, Images, ImagePlus, Moon, PanelLeft, Search, Settings, Tags } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { workService } from "@/services";
import type { Work } from "@/types/api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useWorkspaceStore } from "@/stores/workspace";
import { useWorkspace } from "@/components/workspace/useWorkspace";
import { cn } from "@/lib/utils";

interface Command { id: string; title: string; subtitle?: string; icon: React.ReactNode; action: () => void; work?: Work }

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { openWork } = useWorkspace();
  const { resolvedTheme, setTheme } = useTheme();
  const setSidebarOpen = useWorkspaceStore((state) => state.setSidebarOpen);
  const [query, setQuery] = useState("");
  const [works, setWorks] = useState<Work[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const requestRef = useRef(0);

  useEffect(() => {
    if (!open) { setQuery(""); setWorks([]); setActiveIndex(0); return; }
    const request = ++requestRef.current;
    const timer = window.setTimeout(() => {
      void workService.list({ page: 1, page_size: 6, keyword: query.trim() || undefined, sort_by: "updated_at", sort_order: "desc" }).then((res) => {
        if (request === requestRef.current && res.data.code === 0) setWorks(res.data.data?.items || []);
      }).catch(() => { if (request === requestRef.current) setWorks([]); });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  const commands = useMemo<Command[]>(() => {
    const workCommands = works.map((work) => ({ id: `work-${work.id}`, title: work.title, subtitle: work.tags?.map((tag) => `#${tag.name}`).join(" "), icon: <FileImage className="size-4" />, work, action: () => openWork(work.id, work.title) }));
    const actions: Command[] = [
      { id: "create", title: t("workspace.commandCreate"), subtitle: t("nav.works"), icon: <ImagePlus className="size-4" />, action: () => navigate("/works/create") },
      { id: "works", title: t("workspace.allWorks"), subtitle: t("nav.works"), icon: <Images className="size-4" />, action: () => navigate("/") },
      { id: "collections", title: t("nav.collections"), icon: <FolderOpen className="size-4" />, action: () => navigate("/collections") },
      { id: "tags", title: t("nav.tags"), icon: <Tags className="size-4" />, action: () => navigate("/tags") },
      { id: "settings", title: t("nav.settings"), icon: <Settings className="size-4" />, action: () => navigate("/settings") },
      { id: "sidebar", title: t("workspace.toggleSidebar"), icon: <PanelLeft className="size-4" />, action: () => setSidebarOpen(!useWorkspaceStore.getState().sidebarOpen) },
      { id: "theme", title: t("workspace.toggleTheme"), icon: <Moon className="size-4" />, action: () => setTheme(resolvedTheme === "dark" ? "light" : "dark") },
    ];
    const normalized = query.trim().toLowerCase();
    return [...workCommands, ...actions.filter((command) => !normalized || command.title.toLowerCase().includes(normalized))];
  }, [works, query, t, navigate, openWork, resolvedTheme, setTheme, setSidebarOpen]);

  useEffect(() => { setActiveIndex(0); }, [query, works.length]);
  const execute = (command?: Command) => {
    if (!command) return;
    onOpenChange(false);
    try { command.action(); } catch { toast.error(t("workspace.commandFailed")); }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
      <DialogHeader className="sr-only"><DialogTitle>{t("workspace.commandPalette")}</DialogTitle><DialogDescription>{t("workspace.commandDescription")}</DialogDescription></DialogHeader>
      <div className="relative border-b"><Search className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("workspace.commandPlaceholder")} className="h-12 rounded-none border-0 pl-11 pr-16 shadow-none focus-visible:ring-0" onKeyDown={(event) => {
        if (event.key === "ArrowDown") { event.preventDefault(); setActiveIndex((index) => Math.min(index + 1, commands.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((index) => Math.max(index - 1, 0)); }
        if (event.key === "Enter") { event.preventDefault(); execute(commands[activeIndex]); }
      }} /><kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">ESC</kbd></div>
      <div className="scrollbar-thin max-h-[55vh] overflow-y-auto p-2">
        {commands.length === 0 && <div className="p-8 text-center text-sm text-muted-foreground">{t("workspace.noCommands")}</div>}
        {commands.map((command, index) => <button key={command.id} onMouseEnter={() => setActiveIndex(index)} onClick={() => execute(command)} className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left", index === activeIndex ? "bg-accent" : "hover:bg-accent/50")}>
          <span className="text-muted-foreground">{command.icon}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm">{command.title}</span>{command.subtitle && <span className="block truncate text-xs text-muted-foreground">{command.subtitle}</span>}</span>{command.work && <span className="text-[10px] text-muted-foreground">#{command.work.id}</span>}
        </button>)}
      </div>
      <div className="flex gap-4 border-t px-4 py-2 text-[10px] text-muted-foreground"><span>↑↓ {t("workspace.navigate")}</span><span>↵ {t("workspace.open")}</span></div>
    </DialogContent>
  </Dialog>;
}
