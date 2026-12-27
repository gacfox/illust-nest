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
import { ResponsiveShell, ResponsivePage } from "@/components/responsive/ResponsiveShell";
import { MobileDesktopAction } from "@/components/mobile/MobileDesktopAction";

const ApiDocsPage = lazy(() => import("@/pages/ApiDocsPage"));
const MobileLibrary = lazy(() => import("@/components/responsive/ResponsiveLibrary").then((module) => ({ default: module.ResponsiveLibrary })));
const MobileWorkPreview = lazy(() => import("@/components/mobile/MobileWorkPreview").then((module) => ({ default: module.MobileWorkPreview })));
const ImportPage = lazy(() => import("@/pages/ImportPage").then((module) => ({ default: module.ImportPage })));
const InboxPage = lazy(() => import("@/pages/InboxPage").then((module) => ({ default: module.InboxPage })));
const MobileCollectionsPage = lazy(() => import("@/components/mobile/MobileCollectionsPage").then((module) => ({ default: module.MobileCollectionsPage })));
const MobileCollectionWorksPage = lazy(() => import("@/components/mobile/MobileCollectionWorksPage").then((module) => ({ default: module.MobileCollectionWorksPage })));
const MobileTagsPage = lazy(() => import("@/components/mobile/MobileTagsPage").then((module) => ({ default: module.MobileTagsPage })));
const MobileStatisticsPage = lazy(() => import("@/components/mobile/MobileStatisticsPage").then((module) => ({ default: module.MobileStatisticsPage })));
const MobilePreferencesPage = lazy(() => import("@/components/mobile/MobilePreferencesPage").then((module) => ({ default: module.MobilePreferencesPage })));
const MobileEditRedirect = lazy(() => import("@/components/responsive/ResponsiveLibrary").then((module) => ({ default: module.MobileEditRedirect })));

function PreviewRoute({ publicMode = false }: { publicMode?: boolean }) {
  return <ResponsivePage mobile={<MobileWorkPreview publicMode={publicMode} />}>
    <WorkPreviewPage publicMode={publicMode} />
  </ResponsivePage>;
}

export function RoutesView() {
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route element={<RequireAuth><ResponsiveShell /></RequireAuth>}>
      <Route path="/" element={<ResponsivePage mobile={<MobileLibrary />}><HomePage /></ResponsivePage>} />
      <Route path="/works/new" element={<Navigate to="/works/create" replace />} />
      <Route path="/works/create" element={<WorkEditPage />} />
      <Route path="/imports/new" element={<Suspense fallback={null}><ImportPage /></Suspense>} />
      <Route path="/inbox" element={<Suspense fallback={null}><InboxPage /></Suspense>} />
      <Route path="/works/:id/preview" element={<PreviewRoute />} />
      <Route path="/works/:id" element={<ResponsivePage mobile={<MobileEditRedirect />}><WorkEditPage /></ResponsivePage>} />
      <Route path="/works/export" element={<Navigate to="/settings" replace />} />
      <Route path="/collections" element={<ResponsivePage mobile={<MobileCollectionsPage />}><CollectionsPage /></ResponsivePage>} />
      <Route path="/collections/:id/works" element={<ResponsivePage mobile={<MobileCollectionWorksPage />}><CollectionWorksPage /></ResponsivePage>} />
      <Route path="/tags" element={<ResponsivePage mobile={<MobileTagsPage />}><TagsPage /></ResponsivePage>} />
      <Route path="/statistics" element={<ResponsivePage mobile={<MobileStatisticsPage />}><StatisticsPage /></ResponsivePage>} />
      <Route path="/settings" element={<ResponsivePage mobile={<MobilePreferencesPage />}><SettingsPage /></ResponsivePage>} />
    </Route>
    <Route path="/public/works" element={<PublicGalleryGuard><ResponsiveShell publicMode><ResponsivePage mobile={<MobileLibrary publicMode />}><PublicWorksPage /></ResponsivePage></ResponsiveShell></PublicGalleryGuard>} />
    <Route path="/public/works/:id/preview" element={<PublicGalleryGuard><ResponsiveShell publicMode><PreviewRoute publicMode /></ResponsiveShell></PublicGalleryGuard>} />
    <Route path="/api-docs" element={<RequireAuth><ApiDocsGuard><ResponsivePage mobile={<MobileDesktopAction />}><Suspense fallback={null}><ApiDocsPage /></Suspense></ResponsivePage></ApiDocsGuard></RequireAuth>} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes>;
}
