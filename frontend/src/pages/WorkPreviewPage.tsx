import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { useWorkspace } from "@/components/workspace/useWorkspace";
import { CollectionDialog, DeleteWorkDialog } from "@/components/preview/PreviewDialogs";
import { PreviewCanvas } from "@/components/preview/PreviewCanvas";
import { PreviewFilmstrip } from "@/components/preview/PreviewFilmstrip";
import { PreviewInspector } from "@/components/preview/PreviewInspector";
import { PreviewToolbar } from "@/components/preview/PreviewToolbar";
import type { GenerationView } from "@/components/preview/GenerationPanel";
import type {
  InspectorTab,
  PreviewSourceState,
  WorkDetail,
} from "@/components/preview/types";
import { usePreviewCanvas } from "@/components/preview/usePreviewCanvas";
import { useWorkCollections } from "@/components/preview/useWorkCollections";
import {
  parseDownloadFilename,
  resolveDisplaySource,
  saveBlob,
  supportsExifByOriginalPath,
} from "@/components/preview/utils";
import { workService } from "@/services";
import type { ImageExifInfo } from "@/types/api";
import { cn } from "@/lib/utils";

export function WorkPreviewPage({
  publicMode = false,
}: {
  publicMode?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const workId = Number(id);
  const { ensureWork, closeWork } = useWorkspace();
  const [loading, setLoading] = useState(true);
  const [work, setWork] = useState<WorkDetail | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("info");
  const [generationView, setGenerationView] = useState<GenerationView>("ai");
  const [exifRequest, setExifRequest] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const exifCache = useRef(new Map<number, ImageExifInfo>());
  const collections = useWorkCollections(workId);

  useEffect(() => {
    if (!workId) {
      navigate(publicMode ? "/public/works" : "/", { replace: true });
      return;
    }
    let cancelled = false;
    setLoading(true);
    setWork(null);
    setActiveIndex(0);
    const load = async (): Promise<void> => {
      try {
        const response = publicMode
          ? await workService.getPublic(workId)
          : await workService.get(workId);
        if (cancelled) return;
        if (response.data.code === 0) {
          const detail = response.data.data as WorkDetail;
          setWork(detail);
          if (!publicMode) ensureWork(workId, detail.title);
        }
      } catch (error) {
        if (!cancelled) console.error(t("works.loadFailed"), error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [workId, navigate, publicMode, ensureWork, t]);

  const images = useMemo(() => work?.images ?? [], [work?.images]);
  const activeImage = images[activeIndex];
  const activeDisplay = activeImage ? resolveDisplaySource(activeImage) : null;
  const activeImageSupportsExif = supportsExifByOriginalPath(
    activeImage?.original_path,
  );
  const previewSource = location.state as PreviewSourceState | undefined;
  const canvas = usePreviewCanvas({
    activeImage,
    activeDisplay,
    activeIndex,
    alt: work?.title ?? "",
  });

  useEffect(() => {
    if (activeIndex > 0 && activeIndex >= images.length) {
      setActiveIndex(Math.max(0, images.length - 1));
    }
  }, [activeIndex, images.length]);

  useEffect(() => {
    if (canvas.colorPanelOpen || canvas.colorAnalysisOpen) {
      setInspectorOpen(true);
      setInspectorTab("color");
    }
  }, [canvas.colorPanelOpen, canvas.colorAnalysisOpen]);

  const selectImage = (index: number): void => {
    const next = Math.max(0, Math.min(index, images.length - 1));
    if (next === activeIndex) return;
    setActiveIndex(next);
    setGenerationView("ai");
    setExifRequest(0);
  };
  const goPrevious = (): void => selectImage(activeIndex - 1);
  const goNext = (): void => selectImage(activeIndex + 1);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (collections.open || deleteDialogOpen || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('[role="menu"], [role="dialog"], [role="alertdialog"]')) {
        return;
      }
      if (
        target?.isContentEditable ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT"
      ) {
        return;
      }
      if (event.key === "Escape") {
        if (canvas.dismissColorLayer()) return;
        if (inspectorTab !== "info") {
          setInspectorTab("info");
          return;
        }
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        if (inspectorOpen) setInspectorOpen(false);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrevious();
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [
    activeIndex,
    images.length,
    collections.open,
    deleteDialogOpen,
    focusMode,
    inspectorOpen,
    inspectorTab,
    canvas.dismissColorLayer,
  ]);

  useEffect(() => {
    if (!focusMode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [focusMode]);

  const handleDownload = async (
    imageId?: number,
    label?: string,
  ): Promise<void> => {
    if (!workId || downloading || publicMode) return;
    setDownloading(true);
    try {
      const response = await workService.downloadImages(workId, imageId);
      const disposition = (
        response.headers as Record<string, string | undefined>
      )["content-disposition"];
      const filename =
        parseDownloadFilename(disposition) ||
        (typeof imageId === "number"
          ? `${work?.title || "work"}-${label || "image"}.bin`
          : `${work?.title || "work"}-originals.zip`);
      saveBlob(response.data, filename);
      toast.success(t("preview.downloadStarted"));
    } catch (error) {
      console.error(t("preview.downloadFailed"), error);
      toast.error(t("preview.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!workId || publicMode) return;
    setDeleting(true);
    try {
      await workService.delete(workId);
      setDeleteDialogOpen(false);
      closeWork(workId);
    } catch (error) {
      console.error(t("works.deleteFailed"), error);
    } finally {
      setDeleting(false);
    }
  };

  const showGeneration = (view: GenerationView): void => {
    setInspectorOpen(true);
    setInspectorTab("generation");
    setGenerationView(view);
    if (view === "exif") {
      if (!activeImageSupportsExif) {
        toast.error(t("preview.exifOnlyJpgTiff"));
        return;
      }
      setExifRequest((request) => request + 1);
    }
  };

  const toggleColorPicking = (): void => {
    setInspectorOpen(true);
    setInspectorTab("color");
    canvas.setColorAnalysisOpen(false);
    canvas.setColorPicking((picking) => !picking);
  };

  const toggleColorAnalysis = (): void => {
    const nextOpen = !canvas.colorAnalysisOpen;
    setInspectorOpen(true);
    setInspectorTab("color");
    canvas.setColorAnalysisOpen(nextOpen);
    if (nextOpen) {
      canvas.setColorPanelOpen(false);
      canvas.setColorPicking(false);
    }
  };

  const rootClass = cn(
    "relative isolate flex w-full min-w-0 flex-col overflow-hidden bg-background",
    focusMode
      ? "fixed inset-0 z-50 h-[100dvh]"
      : publicMode
        ? "h-[calc(100dvh-3rem)] min-h-[32rem]"
        : "h-full min-h-0",
  );

  if (loading) {
    return (
      <div className={cn(rootClass, "items-center justify-center")}>
        <div className="text-sm text-muted-foreground">{t("app.loading")}</div>
      </div>
    );
  }

  if (!work) {
    return (
      <div className={cn(rootClass, "items-center justify-center")}>
        <div className="text-sm text-muted-foreground">
          {t("works.workNotFound")}
        </div>
      </div>
    );
  }

  return (
    <div className={rootClass}>
      <div className="flex min-h-0 min-w-0 flex-1">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <PreviewToolbar
            title={work.title}
            activeIndex={activeIndex}
            imageCount={images.length}
            pixelScale={canvas.pixelScale}
            hasImage={Boolean(activeImage)}
            hasAIMetadata={Boolean(activeImage?.ai_metadata)}
            supportsExif={activeImageSupportsExif}
            publicMode={publicMode}
            downloading={downloading}
            colorPicking={canvas.colorPicking}
            colorAnalysisOpen={canvas.colorAnalysisOpen}
            inspectorOpen={inspectorOpen}
            focusMode={focusMode}
            onPrevious={goPrevious}
            onNext={goNext}
            onZoomIn={canvas.zoomIn}
            onZoomOut={canvas.zoomOut}
            onActualPixels={canvas.showActualPixels}
            onReset={canvas.resetTransform}
            onToggleColorPicking={toggleColorPicking}
            onToggleColorAnalysis={toggleColorAnalysis}
            onShowAIMetadata={() => showGeneration("ai")}
            onShowExif={() => showGeneration("exif")}
            onDownloadActive={() => {
              if (activeImage) {
                void handleDownload(activeImage.id, `P${activeIndex + 1}`);
              }
            }}
            onToggleInspector={() => setInspectorOpen((open) => !open)}
            onToggleFocus={() => setFocusMode((focused) => !focused)}
          />
          <PreviewCanvas
            controller={canvas}
            activeImage={activeImage}
            activeDisplay={activeDisplay}
            publicMode={publicMode}
            title={work.title}
            activeIndex={activeIndex}
            imageCount={images.length}
            onPrevious={goPrevious}
            onNext={goNext}
          />
          <PreviewFilmstrip
            images={images}
            activeIndex={activeIndex}
            title={work.title}
            publicMode={publicMode}
            onSelect={selectImage}
          />
        </main>

        {inspectorOpen && (
          <div className="absolute inset-y-0 right-0 z-30 w-[min(22rem,90vw)] border-l border-border bg-background shadow-xl md:static md:z-auto md:w-80 md:shadow-none xl:w-96">
            <PreviewInspector
              work={work}
              workId={workId}
              images={images}
              activeImage={activeImage}
              publicMode={publicMode}
              activeTab={inspectorTab}
              generationView={generationView}
              exifRequest={exifRequest}
              exifCache={exifCache}
              canvas={canvas}
              downloading={downloading}
              onTabChange={setInspectorTab}
              onGenerationViewChange={showGeneration}
              onCollapse={() => setInspectorOpen(false)}
              onDownload={(imageId, label) =>
                void handleDownload(imageId, label)
              }
              onOpenCollections={() => void collections.openDialog()}
              onEdit={() =>
                navigate(`/works/${work.id}`, { state: previewSource })
              }
              onDelete={() => setDeleteDialogOpen(true)}
              onReturnPublic={() => navigate("/public/works")}
            />
          </div>
        )}
      </div>

      {!publicMode && <CollectionDialog controller={collections} />}
      {!publicMode && (
        <DeleteWorkDialog
          open={deleteDialogOpen}
          deleting={deleting}
          onOpenChange={setDeleteDialogOpen}
          onConfirm={() => void handleDelete()}
        />
      )}
    </div>
  );
}
