import { FileImage, Images, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { useWorkspaceStore } from "@/stores/workspace";
import { useWorkspace } from "@/components/workspace/useWorkspace";
import { cn } from "@/lib/utils";

export function EditorTabs() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { closeWork } = useWorkspace();
  const openWorks = useWorkspaceStore((state) => state.openWorks);
  const lastBrowserPath = useWorkspaceStore((state) => state.lastBrowserPath);
  const match = location.pathname.match(/^\/works\/(\d+)(?:\/preview)?\/?$/);
  const activeId = match ? Number(match[1]) : null;
  const section = location.pathname.split("/")[1];
  const params = new URLSearchParams(location.search);
  let homeTitle = t("workspace.allWorks");
  if (section === "collections") homeTitle = t("nav.collections");
  else if (section === "tags") homeTitle = t("nav.tags");
  else if (section === "statistics") homeTitle = t("nav.statistics");
  else if (section === "settings") homeTitle = t("nav.settings");
  else if (section === "inbox") homeTitle = t("workspace.inbox");
  else if (section === "imports") homeTitle = t("workspace.importQuick");
  else if (location.pathname === "/works/create") homeTitle = t("works.create");
  else if (params.get("rating_min") === "5") homeTitle = t("workspace.highRated");
  else if (params.get("public") === "public") homeTitle = t("workspace.publicWorks");

  return <div className="flex h-9 shrink-0 items-stretch overflow-x-auto border-b bg-panel scrollbar-thin" role="tablist" aria-label={t("workspace.openTabs")}>
    <button role="tab" aria-selected={!activeId} onClick={() => activeId && navigate(lastBrowserPath || "/")} className={cn("flex min-w-32 max-w-52 shrink-0 items-center gap-2 border-r px-3 text-left text-xs", !activeId ? "border-t-2 border-t-foreground bg-workspace" : "text-muted-foreground hover:bg-accent/40")}>
      <Images className="size-3.5 shrink-0" /><span className="truncate">{homeTitle}</span>
    </button>
    {openWorks.map((work) => <div key={work.id} className={cn("group flex min-w-32 max-w-56 shrink-0 items-center border-r text-xs", activeId === work.id ? "border-t-2 border-t-foreground bg-workspace" : "text-muted-foreground hover:bg-accent/40")}>
      <button role="tab" aria-selected={activeId === work.id} onClick={() => navigate(`/works/${work.id}/preview`)} className="flex min-w-0 flex-1 items-center gap-2 self-stretch px-3 text-left">
        <FileImage className="size-3.5 shrink-0" /><span className="truncate">{work.title}</span>
      </button>
      <button onClick={() => closeWork(work.id)} className="mr-1 flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("workspace.closeTab", { title: work.title })}><X className="size-3" /></button>
    </div>)}
    <div className="min-w-4 flex-1" />
  </div>;
}
