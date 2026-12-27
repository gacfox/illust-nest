import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CircleAlert, Eye, EyeOff, Loader2, LockKeyhole, LogIn, UserRound } from "lucide-react";
import { authService } from "@/services";
import { useAuthStore } from "@/stores";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { AuthShell } from "@/components/auth/AuthShell";
import { getApiErrorMessage } from "@/components/auth/authError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const { status } = useSystemStatus();
  const siteTitle = status?.site_title || "Illust Nest";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = siteTitle;
  }, [siteTitle]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError("");
    setLoading(true);
    try {
      const response = await authService.login({ username: username.trim(), password });
      if (response.data.code !== 0) {
        setError(response.data.message || t("auth.loginFailed"));
        return;
      }
      const { user, token } = response.data.data;
      setAuth(user, token);
      const stateFrom = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
      const queryFrom = new URLSearchParams(location.search).get("from");
      const destination = stateFrom?.pathname
        ? `${stateFrom.pathname}${stateFrom.search || ""}`
        : queryFrom || "/";
      navigate(destination.startsWith("/") && !destination.startsWith("//") ? destination : "/", { replace: true });
    } catch (reason) {
      setError(getApiErrorMessage(reason, t("auth.loginFailed")));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      siteTitle={siteTitle}
      eyebrow="ADMIN CONSOLE"
      title={t("auth.welcomeBack")}
      description={t("auth.loginDescription")}
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm text-destructive" role="alert">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="username">{t("auth.username")}</Label>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="username"
              type="text"
              autoComplete="username"
              autoFocus
              required
              disabled={loading}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="h-10 pl-9"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t("auth.password")}</Label>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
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
        <Button type="submit" className="h-10 w-full" disabled={loading || !username.trim() || !password}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
          {loading ? t("auth.loggingIn") : t("auth.login")}
        </Button>
      </form>
    </AuthShell>
  );
}
