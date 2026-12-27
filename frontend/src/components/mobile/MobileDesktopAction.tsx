import { ArrowLeft, Monitor } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function MobileDesktopAction() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return <div className="flex min-h-[65dvh] flex-col items-center justify-center gap-4 px-8 text-center">
    <Monitor className="size-8 text-muted-foreground" />
    <div className="space-y-2">
      <h1 className="text-base font-semibold">{t("mobile.desktopOnlyTitle")}</h1>
      <p className="text-sm leading-6 text-muted-foreground">{t("mobile.desktopOnlyDescription")}</p>
    </div>
    <Button variant="outline" onClick={() => navigate("/")}><ArrowLeft className="size-4" />{t("mobile.backLibrary")}</Button>
  </div>;
}
