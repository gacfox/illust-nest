import { BrowserRouter as Router } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ThemeProvider } from "next-themes";
import { RefreshCw } from "lucide-react";
import { RoutesView } from "@/Routes";
import { useSystemStatus } from "@/hooks/useSystemStatus";
import { SystemStatusProvider } from "@/components/SystemStatusProvider";
import { InitPage } from "@/pages/InitPage";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";

function AppContent() {
  const { t } = useTranslation();
  const { status, loading, error, refresh } = useSystemStatus();
  if (loading && !status) return <div className="flex h-full items-center justify-center bg-background text-sm text-muted-foreground">{t("app.loading")}</div>;
  if (error && !status) return <div className="flex h-full flex-col items-center justify-center gap-4 bg-background px-6 text-center"><div><h1 className="text-lg font-semibold">{t("workspace.backendUnavailable")}</h1><p className="mt-2 max-w-md text-sm text-muted-foreground">{error}</p></div><Button onClick={() => void refresh()}><RefreshCw className="size-4" />{t("workspace.retry")}</Button></div>;
  if (!status?.initialized) return <InitPage />;
  return <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><RoutesView /></Router>;
}

function App() {
  return <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="theme_preference" disableTransitionOnChange>
    <SystemStatusProvider><AppContent /><Toaster position="top-center" richColors closeButton /></SystemStatusProvider>
  </ThemeProvider>;
}

export default App;
