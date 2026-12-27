import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "@/pages/LoginPage";
import { HomePage } from "@/pages/HomePage";
import { SettingsPage } from "@/pages/SettingsPage";
import { WorkEditPage } from "@/pages/WorkEditPage";
import { WorkPreviewPage } from "@/pages/WorkPreviewPage";
import { PublicWorksPage } from "@/pages/PublicWorksPage";
import { TagsPage } from "@/pages/TagsPage";
import { StatisticsPage } from "@/pages/StatisticsPage";
import { CollectionsPage } from "@/pages/CollectionsPage";
import { CollectionWorksPage } from "@/pages/CollectionWorksPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { PublicGalleryGuard } from "@/components/PublicGalleryGuard";
import { ApiDocsGuard } from "@/components/ApiDocsGuard";
import { RequireAuth } from "@/components/RequireAuth";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { PublicShell } from "@/components/PublicShell";

const ApiDocsPage = lazy(() => import("@/pages/ApiDocsPage"));

export function RoutesView() {
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<RequireAuth><WorkspaceShell /></RequireAuth>}>
      <Route path="/" element={<HomePage />} />
      <Route path="/works/new" element={<Navigate to="/works/create" replace />} />
      <Route path="/works/create" element={<WorkEditPage />} />
      <Route path="/works/:id/preview" element={<WorkPreviewPage />} />
      <Route path="/works/:id" element={<WorkEditPage />} />
      <Route path="/works/export" element={<Navigate to="/settings" replace />} />
      <Route path="/collections" element={<CollectionsPage />} />
      <Route path="/collections/:id/works" element={<CollectionWorksPage />} />
      <Route path="/tags" element={<TagsPage />} />
      <Route path="/statistics" element={<StatisticsPage />} />
      <Route path="/settings" element={<SettingsPage />} />
    </Route>
    <Route path="/public/works" element={<PublicGalleryGuard><PublicShell><PublicWorksPage /></PublicShell></PublicGalleryGuard>} />
    <Route path="/public/works/:id/preview" element={<PublicGalleryGuard><PublicShell><WorkPreviewPage publicMode /></PublicShell></PublicGalleryGuard>} />
    <Route path="/api-docs" element={<RequireAuth><ApiDocsGuard><Suspense fallback={null}><ApiDocsPage /></Suspense></ApiDocsGuard></RequireAuth>} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes>;
}
