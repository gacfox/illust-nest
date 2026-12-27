import { useCallback } from "react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";

const nextTheme = {
  system: "light",
  light: "dark",
  dark: "system",
} as const;

export function useCycleTheme() {
  const { t } = useTranslation();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const currentTheme = (theme ?? "system") as keyof typeof nextTheme;
  const next = nextTheme[currentTheme];
  const ThemeIcon: LucideIcon = currentTheme === "system"
    ? Monitor
    : resolvedTheme === "dark"
      ? Moon
      : Sun;
  const toggleTheme = useCallback(() => setTheme(next), [next, setTheme]);
  const toggleLabel = `${t("theme.toggle")} · ${t(`theme.${currentTheme}`)}`;

  return { resolvedTheme, ThemeIcon, toggleTheme, toggleLabel };
}
