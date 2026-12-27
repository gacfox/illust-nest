import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, CircleAlert, Eye, EyeOff, Loader2, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { systemService } from "@/services";
import { useAuthStore } from "@/stores";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { AuthShell } from "@/components/auth/AuthShell";
import { getApiErrorCode, getApiErrorMessage } from "@/components/auth/authError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function InitPage() {
  const { t } = useTranslation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const { status } = useSystemStatus();
  const siteTitle = status?.site_title || "Illust Nest";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [alreadyInitialized, setAlreadyInitialized] = useState(false);

  useEffect(() => {
    document.title = `${t("init.initializing")} · ${siteTitle}`;
  }, [siteTitle, t]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError("");
    setAlreadyInitialized(false);
    if (password !== confirmPassword) {
      setError(t("init.passwordMismatch"));
      return;
    }

    setLoading(true);
    try {
      const response = await systemService.init({ username: username.trim(), password });
      if (response.data.code === 3002) {
        setAlreadyInitialized(true);
        return;
      }
      if (response.data.code !== 0) {
        setError(response.data.message || t("init.failed"));
        return;
      }
      const { user, token } = response.data.data;
      setAuth(user, token);
      window.location.replace("/");
    } catch (reason) {
      if (getApiErrorCode(reason) === 3002) {
        setAlreadyInitialized(true);
      } else {
        setError(getApiErrorMessage(reason, t("init.failed")));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      siteTitle={siteTitle}
      eyebrow="FIRST RUN"
      title={t("init.createAdministrator")}
      description={t("init.localInstanceDescription")}
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {(error || alreadyInitialized) && (
          <div className="rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm text-destructive" role="alert">
            <div className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <span>{alreadyInitialized ? t("init.alreadyInitialized") : error}</span>
            </div>
            {alreadyInitialized && (
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => window.location.assign("/login")}>
                {t("init.goToLogin")}<ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="init-username">{t("auth.username")}</Label>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="init-username"
              type="text"
              autoComplete="username"
              autoFocus
              required
              minLength={3}
              maxLength={50}
              disabled={loading}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-10 pl-9"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="init-password">{t("auth.password")}</Label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="init-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              maxLength={100}
              disabled={loading}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-10 pl-9 pr-10"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 size-7 -translate-y-1/2 text-muted-foreground"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
              title={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="init-confirm-password">{t("auth.confirmPassword")}</Label>
          <div className="relative">
            <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="init-confirm-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={6}
              maxLength={100}
              disabled={loading}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="h-10 pl-9"
            />
          </div>
        </div>
        <Button type="submit" className="h-10 w-full" disabled={loading || username.trim().length < 3 || password.length < 6 || !confirmPassword}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
          {loading ? t("init.processing") : t("init.initializing")}
        </Button>
      </form>
    </AuthShell>
  );
}
