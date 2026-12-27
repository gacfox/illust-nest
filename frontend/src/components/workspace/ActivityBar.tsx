import { BarChart3, FolderOpen, Images, LogOut, Settings, Tags, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuthStore } from "@/stores";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", key: "works", icon: Images },
  { to: "/collections", key: "collections", icon: FolderOpen },
  { to: "/tags", key: "tags", icon: Tags },
  { to: "/statistics", key: "statistics", icon: BarChart3 },
] as const;

export function ActivityBar() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const section = location.pathname.split("/")[1];

  return (
    <aside className="flex w-12 shrink-0 flex-col items-center border-r bg-rail py-2" aria-label={t("workspace.activityBar")}>
      <nav className="flex flex-1 flex-col gap-1" aria-label={t("workspace.navigation")}>
        {items.map(({ to, key, icon: Icon }) => {
          const active = key === "works" ? section === "" || section === "works" || section === "inbox" || section === "imports" : section === key;
          return (
            <Tooltip key={key}>
              <TooltipTrigger asChild>
                <NavLink to={to} aria-label={t(`nav.${key}`)} className={cn("flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground", active && "bg-accent text-foreground shadow-sm")}>
                  <Icon className="size-[18px]" />
                </NavLink>
              </TooltipTrigger>
              <TooltipContent side="right">{t(`nav.${key}`)}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>
      <div className="flex flex-col gap-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-9 text-muted-foreground" aria-label={t("user.menu")}><UserRound className="size-[18px]" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" className="w-44">
            <DropdownMenuLabel className="truncate">{user?.username || t("user.defaultName")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate("/settings#settings-security")}>{t("settings.resetPassword")}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { clearAuth(); navigate("/login"); }}><LogOut className="size-4" />{t("auth.logout")}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <NavLink to="/settings" aria-label={t("nav.settings")} className={cn("flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground", section === "settings" && "bg-accent text-foreground")}><Settings className="size-[18px]" /></NavLink>
          </TooltipTrigger>
          <TooltipContent side="right">{t("nav.settings")}</TooltipContent>
        </Tooltip>
      </div>
    </aside>
  );
}
