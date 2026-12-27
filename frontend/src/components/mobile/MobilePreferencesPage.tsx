import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  ChevronRight,
  Globe2,
  LogOut,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { cn } from "@/lib/utils";
import { useAuthStore, useI18nStore, useSystemStore } from "@/stores";
import type { AppLanguage } from "@/i18n";

export function MobilePreferencesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { status } = useSystemStatus();
  const settings = useSystemStore((state) => state.settings);
  const language = useI18nStore((state) => state.language);
  const setLanguage = useI18nStore((state) => state.setLanguage);
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const publicGalleryEnabled =
    settings?.public_gallery_enabled ?? status?.public_gallery_enabled ?? false;

  const themeOptions = [
    { value: "light", label: t("theme.light"), icon: Sun },
    { value: "dark", label: t("theme.dark"), icon: Moon },
    { value: "system", label: t("theme.system"), icon: Monitor },
  ];
  const languageOptions: Array<{ value: AppLanguage; label: string }> = [
    { value: "zh-CN", label: t("settings.languageZhCN") },
    { value: "zh-TW", label: t("settings.languageZhTW") },
    { value: "en-US", label: t("settings.languageEnUS") },
    { value: "ja-JP", label: t("settings.languageJaJP") },
  ];

  const logout = (): void => {
    clearAuth();
    navigate("/login", { replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-6 p-4">
      <h1 className="text-xl font-semibold">{t("settings.title")}</h1>

      <section className="space-y-3" aria-labelledby="mobile-theme-title">
        <h2 id="mobile-theme-title" className="text-sm font-medium text-muted-foreground">
          {t("theme.toggle")}
        </h2>
        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-label={t("theme.toggle")}
        >
          {themeOptions.map(({ value, label, icon: Icon }) => {
            const selected = (theme ?? "system") === value;
            return (
              <button
                type="button"
                key={value}
                className={cn(
                  "flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg border bg-card px-2 text-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
                )}
                onClick={() => setTheme(value)}
                aria-pressed={selected}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="mobile-language-title">
        <h2 id="mobile-language-title" className="text-sm font-medium text-muted-foreground">
          {t("settings.language")}
        </h2>
        <div className="space-y-2" role="group" aria-label={t("settings.language")}>
          {languageOptions.map((option) => {
            const selected = language === option.value;
            return (
              <button
                type="button"
                key={option.value}
                className={cn(
                  "flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border bg-card px-4 text-left text-sm transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected && "border-primary bg-accent/60",
                )}
                onClick={() => setLanguage(option.value)}
                aria-pressed={selected}
              >
                <span>{option.label}</span>
                {selected && <Check className="size-4 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>
      </section>

      {publicGalleryEnabled && (
        <section className="space-y-3" aria-labelledby="mobile-public-gallery-title">
          <h2
            id="mobile-public-gallery-title"
            className="text-sm font-medium text-muted-foreground"
          >
            {t("workspace.publicGallery")}
          </h2>
          <Button
            asChild
            type="button"
            variant="outline"
            className="min-h-14 w-full justify-between px-4"
          >
            <Link to="/public/works">
              <span className="flex min-w-0 items-center gap-3">
                <Globe2 className="size-5 shrink-0" />
                <span className="truncate">{t("workspace.publicGallery")}</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </Button>
        </section>
      )}

      <section className="space-y-3 border-t pt-5" aria-labelledby="mobile-account-title">
        <h2 id="mobile-account-title" className="text-sm font-medium text-muted-foreground">
          {t("auth.username")}
        </h2>
        <p className="rounded-lg border bg-card px-4 py-3 text-sm font-medium">
          {user?.username ?? t("user.defaultName")}
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full justify-start px-4 text-destructive hover:text-destructive"
          onClick={logout}
        >
          <LogOut className="size-4" />
          {t("auth.logout")}
        </Button>
      </section>
    </div>
  );
}

export default MobilePreferencesPage;
