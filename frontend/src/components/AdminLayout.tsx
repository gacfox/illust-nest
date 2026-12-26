import { useState, useEffect } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore, useSystemStore } from "@/stores";
import { useTheme } from "@/components/ThemeProvider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Images,
  Download,
  FolderKanban,
  Tags,
  BarChart3,
  Settings,
  ChevronLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  UserCircle2,
  LogOut,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";

type BreadcrumbItem = {
  label: string;
  href?: string;
};

type AdminLayoutProps = {
  title: string;
  breadcrumbs: BreadcrumbItem[];
  children: React.ReactNode;
  headerAction?: React.ReactNode;
  onLogout?: () => void;
};

function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      {items.map((item, index) => (
        <span
          key={`${item.label}-${index}`}
          className="flex items-center gap-2"
        >
          {item.href ? (
            <a href={item.href} className="hover:text-foreground">
              {item.label}
            </a>
          ) : (
            <span className="text-foreground">{item.label}</span>
          )}
          {index < items.length - 1 && <span>/</span>}
        </span>
      ))}
    </div>
  );
}

export function AdminLayout({
  title,
  breadcrumbs,
  children,
  headerAction,
  onLogout,
}: AdminLayoutProps) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(() => {
    const stored = localStorage.getItem("sidebar_collapsed");
    return stored === "true";
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const systemSettings = useSystemStore((state) => state.settings);
  const siteTitle = systemSettings?.site_title || "Illust Nest";
  const { theme, resolvedTheme, setTheme } = useTheme();
  const location = useLocation();
  const isPublicRoute = location.pathname.startsWith("/public/");

  const navItems = [
    { to: "/", label: t("nav.works"), icon: Images },
    { to: "/works/export", label: t("nav.export"), icon: Download },
    { to: "/collections", label: t("nav.collections"), icon: FolderKanban },
    { to: "/tags", label: t("nav.tags"), icon: Tags },
    { to: "/statistics", label: t("nav.statistics"), icon: BarChart3 },
    { to: "/settings", label: t("nav.settings"), icon: Settings },
  ];

  useEffect(() => {
    localStorage.setItem("sidebar_collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    document.title = `${title} - ${siteTitle}`;
  }, [title, siteTitle]);

  const toggleTheme = () => {
    const order: ("system" | "light" | "dark")[] = ["system", "light", "dark"];
    const currentIndex = order.indexOf(theme);
    const nextIndex = (currentIndex + 1) % order.length;
    setTheme(order[nextIndex]);
  };

  const getThemeIcon = (size: string = "h-4 w-4") => {
    if (theme === "system") {
      return <Monitor className={size} />;
    }
    return resolvedTheme === "dark" ? (
      <Moon className={size} />
    ) : (
      <Sun className={size} />
    );
  };

  if (isPublicRoute) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link to="/public/works" className="flex items-center gap-2">
              <img
                src="/logo.png"
                alt={siteTitle}
                className="h-7 w-7 rounded-md object-contain"
              />
              <span className="text-sm font-semibold">{siteTitle}</span>
            </Link>
            <div className="text-sm text-muted-foreground">{title}</div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 h-14 bg-card border-b border-border flex items-center justify-between px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(true)}
          aria-label={t("sidebar.openMenu")}
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="text-sm font-semibold">{title}</div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={t("theme.toggle")}
          >
            {getThemeIcon()}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("user.menu")}>
                <UserCircle2 className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel className="truncate">
                {user?.username || t("user.defaultName")}
              </DropdownMenuLabel>
              {onLogout && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={onLogout}>
                    <LogOut className="h-4 w-4" />
                    {t("auth.logout")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 bg-card border-r border-border p-4 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div className="font-bold">{siteTitle}</div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                aria-label={t("sidebar.closeMenu")}
              >
                <ChevronLeft className="h-5 w-5" />
              </Button>
            </div>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      [
                        "flex items-center gap-3 rounded-md px-3 py-2 text-sm",
                        isActive
                          ? "bg-accent text-foreground"
                          : "text-muted-foreground hover:text-foreground hover:bg-accent",
                      ].join(" ")
                    }
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      <div className="flex">
        <aside
          className={[
            "hidden lg:flex h-screen sticky top-0 border-r border-border bg-card flex-col transition-all",
            collapsed ? "w-16" : "w-60",
          ].join(" ")}
        >
          <div
            className={[
              "h-16 flex items-center px-4",
              collapsed ? "justify-center px-0" : "justify-between",
            ].join(" ")}
          >
            <div className="flex items-center gap-2 overflow-hidden">
              <img
                src="/logo.png"
                alt={siteTitle}
                className="h-8 w-8 rounded-md object-contain"
              />
              {!collapsed && <span className="font-semibold">{siteTitle}</span>}
            </div>
          </div>
          <nav className="px-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    [
                      "flex items-center rounded-md text-sm",
                      collapsed
                        ? "mx-auto h-10 w-10 justify-center p-0"
                        : "gap-3 px-3 py-2",
                      isActive
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent",
                    ].join(" ")
                  }
                >
                  <Icon className={collapsed ? "h-5 w-5 shrink-0" : "h-4 w-4 shrink-0"} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <div className="flex-1 min-w-0">
          <header className="hidden lg:flex h-16 border-b border-border bg-card items-center justify-between px-6">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setCollapsed(!collapsed)}
                aria-label={
                  collapsed ? t("sidebar.openMenu") : t("sidebar.collapseMenu")
                }
                title={
                  collapsed ? t("sidebar.openMenu") : t("sidebar.collapseMenu")
                }
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-5 w-5" />
                ) : (
                  <PanelLeftClose className="h-5 w-5" />
                )}
              </Button>
              <Breadcrumbs items={breadcrumbs} />
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={t("theme.toggle")}
              >
                {getThemeIcon("h-5 w-5")}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("user.menu")}
                  >
                    <UserCircle2 className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel className="truncate">
                    {user?.username || t("user.defaultName")}
                  </DropdownMenuLabel>
                  {onLogout && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={onLogout}>
                        <LogOut className="h-4 w-4" />
                        {t("auth.logout")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main className="px-4 py-6 lg:px-6 lg:py-8">
            <div className="mb-6 flex items-center justify-between gap-3">
              <h1 className="text-2xl font-semibold">{title}</h1>
              {headerAction ? (
                <div className="shrink-0">{headerAction}</div>
              ) : null}
            </div>
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
