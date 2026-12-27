import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useTheme } from "next-themes";
import { Download, FileArchive, KeyRound } from "lucide-react";
import { toast } from "sonner";

import { APIKeySettings } from "@/components/APIKeySettings";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { systemService, authService, workService } from "@/services";
import { useAuthStore, useI18nStore, useSystemStore } from "@/stores";
import type { AppLanguage } from "@/i18n";
import type { SystemSettings } from "@/types/api";

const defaultSettings: SystemSettings = {
  public_gallery_enabled: false,
  api_docs_enabled: true,
  site_title: "",
  imagemagick_enabled: false,
  imagemagick_version: "v7",
};

function parseFilename(contentDisposition?: string): string {
  if (!contentDisposition) return "illust-nest-images.zip";
  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const basicMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
  return basicMatch?.[1] || "illust-nest-images.zip";
}

function errorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const message = (error as { response?: { data?: { message?: unknown } } })
      .response?.data?.message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

export function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const language = useI18nStore((state) => state.language);
  const setLanguage = useI18nStore((state) => state.setLanguage);
  const setSettings = useSystemStore((state) => state.setSettings);
  const { theme, setTheme } = useTheme();
  const [settings, setLocalSettings] = useState<SystemSettings>(defaultSettings);
  const [siteTitle, setSiteTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingImageMagick, setTestingImageMagick] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await systemService.getSettings();
      if (res.data.code === 0) {
        setSettings(res.data.data);
        setLocalSettings(res.data.data);
        setSiteTitle(res.data.data.site_title);
      } else {
        toast.error(res.data.message || t("settings.loadFailed"));
      }
    } catch (error) {
      toast.error(errorMessage(error, t("settings.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [setSettings, t]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const saveSettings = async (
    nextSettings: SystemSettings,
    rollbackSettings?: SystemSettings,
  ) => {
    setSaving(true);
    try {
      const res = await systemService.updateSettings(nextSettings);
      if (res.data.code === 0) {
        setSettings(nextSettings);
        setLocalSettings(nextSettings);
        setSiteTitle(nextSettings.site_title);
        toast.success(t("settings.saveSuccess"));
      } else {
        if (rollbackSettings) setLocalSettings(rollbackSettings);
        toast.error(res.data.message || t("settings.saveFailed"));
      }
    } catch (error) {
      if (rollbackSettings) setLocalSettings(rollbackSettings);
      toast.error(errorMessage(error, t("settings.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const handleAutoSave = (nextSettings: SystemSettings) => {
    const previousSettings = settings;
    setLocalSettings(nextSettings);
    void saveSettings(nextSettings, previousSettings);
  };

  const handleTestImageMagick = async () => {
    setTestingImageMagick(true);
    try {
      const res = await systemService.testImageMagick(settings.imagemagick_version);
      if (res.data.code === 0) {
        toast.success(
          t("settings.testSuccess", {
            command: res.data.data.command,
            message: res.data.data.message,
          }),
        );
      } else {
        toast.error(res.data.message || t("settings.testFailed"));
      }
    } catch (error) {
      toast.error(errorMessage(error, t("settings.testFailed")));
    } finally {
      setTestingImageMagick(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await workService.exportImages();
      const disposition = res.headers["content-disposition"];
      const filename = parseFilename(
        typeof disposition === "string" ? disposition : undefined,
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      toast.success(t("export.success"));
    } catch (error) {
      console.error(t("export.failed"), error);
      toast.error(t("export.failed"));
    } finally {
      setExporting(false);
    }
  };

  const handleResetPassword = async () => {
    if (newPassword.length < 6) {
      toast.error(t("settings.passwordMinLength"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("settings.passwordMismatch"));
      return;
    }

    setResettingPassword(true);
    try {
      const res = await authService.resetPassword({ new_password: newPassword });
      if (res.data.code === 0) {
        toast.success(t("settings.resetPasswordSuccess"));
        setPasswordDialogOpen(false);
        setNewPassword("");
        setConfirmPassword("");
        clearAuth();
        navigate("/login");
      } else {
        toast.error(res.data.message || t("settings.resetPasswordFailed"));
      }
    } catch (error) {
      toast.error(errorMessage(error, t("settings.resetPasswordFailed")));
    } finally {
      setResettingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">
        {t("app.loading")}
      </div>
    );
  }

  return (
    <div className="min-h-full p-6">
      <div className="min-w-0 max-w-6xl">
        <SettingsSection id="settings-general" title={t("settings.section")}>
          <div className="max-w-3xl space-y-5">
            <div>
              <Label htmlFor="site-title">{t("settings.siteTitle")}</Label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <Input
                  id="site-title"
                  value={siteTitle}
                  disabled={saving}
                  onChange={(event) => setSiteTitle(event.target.value)}
                  className="max-w-lg"
                />
                <Button
                  className="shrink-0"
                  onClick={() =>
                    void saveSettings({ ...settings, site_title: siteTitle.trim() })
                  }
                  disabled={saving || siteTitle.trim() === settings.site_title}
                >
                  {saving ? t("settings.saving") : t("common.save")}
                </Button>
              </div>
            </div>
            <div className="divide-y divide-border border-y border-border">
              <label
                htmlFor="public_gallery"
                className="flex cursor-pointer items-start gap-3 py-4"
              >
                <Checkbox
                  id="public_gallery"
                  checked={settings.public_gallery_enabled}
                  disabled={saving}
                  onCheckedChange={(checked) =>
                    handleAutoSave({
                      ...settings,
                      public_gallery_enabled: checked === true,
                    })
                  }
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">
                    {t("settings.publicGalleryEnabled")}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {t("settings.publicGalleryHelp")}
                  </span>
                </span>
              </label>
              <label
                htmlFor="api_docs_enabled"
                className="flex cursor-pointer items-center gap-3 py-4"
              >
                <Checkbox
                  id="api_docs_enabled"
                  checked={settings.api_docs_enabled}
                  disabled={saving}
                  onCheckedChange={(checked) =>
                    handleAutoSave({
                      ...settings,
                      api_docs_enabled: checked === true,
                    })
                  }
                />
                <span className="text-sm font-medium text-foreground">
                  {t("settings.apiDocsEnabled")}
                </span>
              </label>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          id="settings-appearance"
          title={t("settings.workspace.appearance")}
        >
          <div className="max-w-2xl divide-y divide-border border-y border-border">
            <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <Label htmlFor="settings-language">{t("settings.language")}</Label>
              <Select
                value={language}
                onValueChange={(value) => setLanguage(value as AppLanguage)}
              >
                <SelectTrigger id="settings-language" className="w-full sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="zh-CN">{t("settings.languageZhCN")}</SelectItem>
                  <SelectItem value="zh-TW">{t("settings.languageZhTW")}</SelectItem>
                  <SelectItem value="en-US">{t("settings.languageEnUS")}</SelectItem>
                  <SelectItem value="ja-JP">{t("settings.languageJaJP")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <Label htmlFor="settings-theme">{t("theme.toggle")}</Label>
              <Select value={theme ?? "system"} onValueChange={setTheme}>
                <SelectTrigger id="settings-theme" className="w-full sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">{t("theme.light")}</SelectItem>
                  <SelectItem value="dark">{t("theme.dark")}</SelectItem>
                  <SelectItem value="system">{t("theme.system")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          id="settings-imagemagick"
          title={t("settings.imageMagickSection")}
          description={t("settings.imageMagickHelp")}
        >
          <div className="max-w-2xl space-y-4">
            <label
              htmlFor="imagemagick_enabled"
              className="flex cursor-pointer items-center gap-3"
            >
              <Checkbox
                id="imagemagick_enabled"
                checked={settings.imagemagick_enabled}
                disabled={saving}
                onCheckedChange={(checked) =>
                  handleAutoSave({
                    ...settings,
                    imagemagick_enabled: checked === true,
                  })
                }
              />
              <span className="text-sm font-medium">
                {t("settings.imageMagickEnabled")}
              </span>
            </label>
            <div>
              <Label htmlFor="imagemagick-version">
                {t("settings.imageMagickVersion")}
              </Label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <Select
                  value={settings.imagemagick_version}
                  onValueChange={(value) =>
                    handleAutoSave({
                      ...settings,
                      imagemagick_version: value as "v6" | "v7",
                    })
                  }
                >
                  <SelectTrigger
                    id="imagemagick-version"
                    className="w-full sm:w-48"
                    disabled={saving || !settings.imagemagick_enabled}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="v7">v7 (magick)</SelectItem>
                    <SelectItem value="v6">v6 (convert)</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  onClick={() => void handleTestImageMagick()}
                  disabled={testingImageMagick || saving}
                >
                  {testingImageMagick ? t("settings.testing") : t("settings.testCommand")}
                </Button>
              </div>
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          id="settings-security"
          title={t("settings.passwordSection")}
          description={t("settings.resetPasswordDescription")}
        >
          <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <KeyRound className="mr-2 h-4 w-4" />
                {t("settings.changePassword")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleResetPassword();
                }}
              >
                <DialogHeader>
                  <DialogTitle>{t("settings.resetPassword")}</DialogTitle>
                  <DialogDescription>
                    {t("settings.resetPasswordDescription")}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="new-password">{t("settings.newPassword")}</Label>
                    <Input
                      id="new-password"
                      type="password"
                      placeholder={t("settings.newPasswordPlaceholder")}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm-password">
                      {t("settings.confirmPassword")}
                    </Label>
                    <Input
                      id="confirm-password"
                      type="password"
                      placeholder={t("settings.confirmPasswordPlaceholder")}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setPasswordDialogOpen(false);
                      setNewPassword("");
                      setConfirmPassword("");
                    }}
                    disabled={resettingPassword}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    disabled={resettingPassword || !newPassword || !confirmPassword}
                  >
                    {resettingPassword
                      ? t("settings.resetting")
                      : t("settings.resetPassword")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </SettingsSection>

        <APIKeySettings />

        <SettingsSection
          id="settings-export"
          title={t("export.exportTitle")}
          description={t("settings.workspace.exportDescription")}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-xs leading-5 text-muted-foreground">
              <p>{t("export.steps.scope")}</p>
              <p>{t("export.steps.note")}</p>
            </div>
            <Button onClick={() => void handleExport()} disabled={exporting}>
              {exporting ? (
                <Download className="mr-2 h-4 w-4 animate-pulse" />
              ) : (
                <FileArchive className="mr-2 h-4 w-4" />
              )}
              {exporting ? t("export.exporting") : t("export.exportButton")}
            </Button>
          </div>
        </SettingsSection>
      </div>
    </div>
  );
}
