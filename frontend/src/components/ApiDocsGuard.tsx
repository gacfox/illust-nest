import { useTranslation } from "react-i18next";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { NotFoundPage } from "@/pages/NotFoundPage";

type ApiDocsGuardProps = {
  children: React.ReactElement;
};

export function ApiDocsGuard({ children }: ApiDocsGuardProps) {
  const { t } = useTranslation();
  const { status, loading } = useSystemStatus();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <p>{t("app.loading")}</p>
      </div>
    );
  }

  if (!status?.api_docs_enabled) {
    return <NotFoundPage />;
  }

  return children;
}
