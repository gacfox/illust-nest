import { useId } from "react";
import { Images, Moon, Palette, Play, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { WorkspaceMark } from "@/components/auth/WorkspaceMark";

interface AuthShellProps {
  siteTitle: string;
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
}

export function AuthShell({ siteTitle, eyebrow, title, description, children }: AuthShellProps) {
  const { t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const titleId = useId();

  return (
    <div className="h-full min-h-svh overflow-y-auto bg-workspace text-foreground">
      <div className="mx-auto flex min-h-svh max-w-[1220px] flex-col p-4 sm:p-6 lg:p-8">
        <header className="flex h-10 shrink-0 items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="" className="size-8 rounded-lg object-cover" />
            <span className="text-sm font-semibold tracking-tight">{siteTitle}</span>
            <span className="hidden rounded border px-1.5 py-0.5 text-[8px] tracking-[0.14em] text-muted-foreground sm:inline">WORKSPACE</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label={t("theme.toggle")}
            title={t("theme.toggle")}
          >
            {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
        </header>

        <div className="flex flex-1 items-center py-6 sm:py-10">
          <div className="grid w-full overflow-hidden rounded-xl border bg-background shadow-[0_20px_70px_-45px_rgba(0,0,0,0.35)] lg:grid-cols-[1.08fr_0.92fr]">
            <section className="auth-workspace-grid relative hidden min-h-[560px] flex-col justify-between overflow-hidden border-r bg-panel p-9 lg:flex xl:p-12" aria-label={t("authShell.personalWorkspace")}>
              <div className="relative z-10">
                <div className="mb-5 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  <Images className="size-3.5" />
                  Personal Library
                </div>
                <h2 className="max-w-sm text-3xl font-semibold leading-tight tracking-[-0.035em] xl:text-4xl">{t("authShell.personalWorkspace")}</h2>
                <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">{t("authShell.description")}</p>
              </div>
              <WorkspaceMark />
              <div className="relative z-10 flex items-center justify-between text-[10px] font-medium tracking-[0.14em] text-muted-foreground">
                <span>LIBRARY · COLOR · FRAMES</span>
                <span className="flex items-center gap-2"><Palette className="size-3.5" /><Play className="size-3.5" /></span>
              </div>
            </section>

            <main className="flex min-h-[520px] items-center bg-background p-6 sm:p-10 lg:min-h-[560px] lg:p-12" aria-labelledby={titleId}>
              <div className="mx-auto w-full max-w-[360px]">
                <div className="mb-8">
                  <div className="mb-3 text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">{eyebrow}</div>
                  <h1 id={titleId} className="text-2xl font-semibold tracking-[-0.025em]">{title}</h1>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
                </div>
                {children}
              </div>
            </main>
          </div>
        </div>

        <footer className="flex h-8 shrink-0 items-center justify-center text-[9px] uppercase tracking-[0.16em] text-muted-foreground sm:justify-start">
          {siteTitle} · {t("authShell.localWorkspace")}
        </footer>
      </div>
    </div>
  );
}
