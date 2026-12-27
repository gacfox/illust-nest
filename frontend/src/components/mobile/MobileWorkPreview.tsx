import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ArrowLeft,
  FileSearch,
  Info,
  Palette,
  Pipette,
  RotateCcw,
  ScanLine,
  Sparkles,
  SwatchBook,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { ColorAnalysisPanel } from "@/components/ColorAnalysisPanel";
import { ColorPickerPanel } from "@/components/ColorPickerPanel";
import {
  GenerationPanel,
  type GenerationView,
} from "@/components/preview/GenerationPanel";
import { PreviewCanvas } from "@/components/preview/PreviewCanvas";
import { PreviewFilmstrip } from "@/components/preview/PreviewFilmstrip";
import type { WorkDetail } from "@/components/preview/types";
import { usePreviewCanvas } from "@/components/preview/usePreviewCanvas";
import {
  parseDownloadFilename,
  resolveDisplaySource,
  saveBlob,
  supportsExifByOriginalPath,
} from "@/components/preview/utils";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { workService } from "@/services";
import type { ImageExifInfo } from "@/types/api";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { MobileWorkInfoPanel } from "./preview/MobileWorkInfoPanel";

type MobilePanel = "info" | "color" | "generation" | null;

const embeddedColorPanelClass =
  "static z-auto w-full max-w-none max-h-none overflow-visible border-white/10 bg-zinc-950 text-white shadow-none";

function MobilePreviewHeader({
  title,
  onBack,
}: {
  title: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  return (
    <header className="shrink-0 border-b border-border bg-background px-2 pt-[env(safe-area-inset-top)]">
      <div className="flex h-12 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          onClick={onBack}
          aria-label={t("common.back")}
          title={t("common.back")}
        >
          <ArrowLeft />
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</h1>
      </div>
    </header>
  );
}

export function MobileWorkPreview({
  publicMode = false,
}: {
  publicMode?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const workId = Number(id);
  const [loading, setLoading] = useState(true);
  const [work, setWork] = useState<WorkDetail | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [panel, setPanel] = useState<MobilePanel>(null);
  const [generationView, setGenerationView] =
    useState<GenerationView>("ai");
  const [exifRequest, setExifRequest] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const exifCache = useRef(new Map<number, ImageExifInfo>());

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setWork(null);
    setActiveIndex(0);
    setPanel(null);
    setGenerationView("ai");
    setExifRequest(0);
    exifCache.current.clear();

    if (!Number.isInteger(workId) || workId <= 0) {
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    const load = async (): Promise<void> => {
      try {
        const response = publicMode
          ? await workService.getPublic(workId)
          : await workService.get(workId);
        if (cancelled) return;
        if (response.data.code === 0) {
          setWork(response.data.data as WorkDetail);
        }
      } catch (error) {
        if (!cancelled) console.error("Failed to load work preview", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [workId, publicMode]);

  const images = useMemo(() => work?.images ?? [], [work?.images]);
  const activeImage = images[activeIndex];
  const activeDisplay = activeImage ? resolveDisplaySource(activeImage) : null;
  const activeImageSupportsExif = supportsExifByOriginalPath(
    activeImage?.original_path,
  );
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
    if (canvas.colorPanelOpen && canvas.pickedColor) {
      setPanel("color");
    }
  }, [canvas.colorPanelOpen, canvas.pickedColor]);

  const selectImage = (index: number): void => {
    const next = Math.max(0, Math.min(index, images.length - 1));
    if (next === activeIndex) return;
    setActiveIndex(next);
    setGenerationView("ai");
    setExifRequest(0);
  };

  const goPrevious = (): void => selectImage(activeIndex - 1);
  const goNext = (): void => selectImage(activeIndex + 1);

  const closePanel = (): void => {
    if (panel === "color") canvas.closeColorFeatures();
    setPanel(null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (panel) {
        event.preventDefault();
        closePanel();
        return;
      }
      canvas.dismissColorLayer();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [panel, canvas.closeColorFeatures, canvas.dismissColorLayer]);

  const handleBack = (): void => {
    const historyState = window.history.state as { idx?: number } | null;
    if (typeof historyState?.idx === "number" && historyState.idx > 0) {
      navigate(-1);
      return;
    }
    navigate(publicMode ? "/public/works" : "/", { replace: true });
  };

  const openInfo = (): void => {
    canvas.setColorPicking(false);
    setPanel("info");
  };

  const openColorPanel = (): void => {
    canvas.setColorPicking(false);
    if (canvas.pickedColor && !canvas.colorAnalysisOpen) {
      canvas.setColorPanelOpen(true);
    }
    setPanel("color");
  };

  const toggleColorPicking = (): void => {
    const nextPicking = !canvas.colorPicking;
    setPanel(null);
    canvas.setColorAnalysisOpen(false);
    canvas.setColorPanelOpen(false);
    canvas.setColorPicking(nextPicking);
  };

  const toggleColorAnalysis = (): void => {
    if (canvas.colorAnalysisOpen && panel === "color") {
      closePanel();
      return;
    }
    canvas.setColorPicking(false);
    canvas.setColorPanelOpen(false);
    canvas.setColorAnalysisOpen(true);
    setPanel("color");
  };

  const showGeneration = (view: GenerationView): void => {
    if (view === "exif" && !activeImageSupportsExif) {
      toast.error(t("preview.exifOnlyJpgTiff"));
      return;
    }
    canvas.setColorPicking(false);
    setPanel("generation");
    setGenerationView(view);
    if (view === "exif") {
      setExifRequest((request) => request + 1);
    }
  };

  const handleDownload = async (): Promise<void> => {
    if (!work || !activeImage || downloading || publicMode) return;
    setDownloading(true);
    try {
      const response = await workService.downloadImages(work.id, activeImage.id);
      const disposition = (
        response.headers as Record<string, string | undefined>
      )["content-disposition"];
      const extension =
        activeImage.original_path?.match(/\.[a-z0-9]+$/i)?.[0] ?? ".bin";
      const filename =
        parseDownloadFilename(disposition) ||
        `${work.title || "work"}-P${activeIndex + 1}${extension}`;
      saveBlob(response.data, filename);
      toast.success(t("preview.downloadStarted"));
    } catch (error) {
      console.error(t("preview.downloadFailed"), error);
      toast.error(t("preview.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  };

  const rootClass =
    "fixed inset-0 z-40 isolate flex h-[100dvh] w-full min-w-0 flex-col overflow-hidden bg-background text-foreground";

  if (loading) {
    return (
      <div className={rootClass}>
        <MobilePreviewHeader title={t("preview.title")} onBack={handleBack} />
        <div className="flex min-h-0 flex-1 items-center justify-center text-sm text-muted-foreground">
          {t("app.loading")}
        </div>
      </div>
    );
  }

  if (!work) {
    return (
      <div className={rootClass}>
        <MobilePreviewHeader title={t("preview.title")} onBack={handleBack} />
        <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground">
          {t("works.workNotFound")}
        </div>
      </div>
    );
  }

  const hasImage = Boolean(activeImage && activeDisplay);
  const sheetTitle =
    panel === "info"
      ? t("preview.workspace.info")
      : panel === "generation"
        ? generationView === "exif"
          ? t("lightbox.exif")
          : t("lightbox.aiMetadata")
        : canvas.colorAnalysisOpen
          ? t("lightbox.colorAnalysis.title")
          : t("preview.workspace.color");

  const bottomTabs = [
    { key: "info" as const, label: t("preview.workspace.info"), icon: Info },
    {
      key: "color" as const,
      label: t("preview.workspace.color"),
      icon: Palette,
    },
    {
      key: "generation" as const,
      label: t("preview.workspace.generation"),
      icon: Sparkles,
    },
  ];

  return (
    <div className={rootClass}>
      <MobilePreviewHeader title={work.title} onBack={handleBack} />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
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

        <div
          className="flex h-12 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-t border-border bg-background px-1"
          aria-label={t("preview.title")}
        >
          <Button
            variant="ghost"
            size="icon"
            className="size-9 shrink-0"
            onClick={canvas.zoomOut}
            disabled={!hasImage}
            aria-label={t("lightbox.zoomOut")}
            title={t("lightbox.zoomOut")}
          >
            <ZoomOut />
          </Button>
          <button
            type="button"
            className="h-9 min-w-14 shrink-0 rounded-md px-1 font-mono text-[11px] text-muted-foreground tabular-nums hover:bg-accent disabled:opacity-50"
            onClick={canvas.showActualPixels}
            disabled={!hasImage}
            aria-label={t("preview.workspace.actualPixels")}
            title={t("preview.workspace.actualPixels")}
          >
            {Math.round(canvas.pixelScale * 100)}%
          </button>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 shrink-0"
            onClick={canvas.zoomIn}
            disabled={!hasImage}
            aria-label={t("lightbox.zoomIn")}
            title={t("lightbox.zoomIn")}
          >
            <ZoomIn />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 shrink-0"
            onClick={canvas.showActualPixels}
            disabled={!hasImage}
            aria-label={t("preview.workspace.actualPixels")}
            title={t("preview.workspace.actualPixels")}
          >
            <ScanLine />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 shrink-0"
            onClick={canvas.resetTransform}
            disabled={!hasImage}
            aria-label={t("lightbox.reset")}
            title={t("lightbox.reset")}
          >
            <RotateCcw />
          </Button>
          <div className="mx-0.5 h-5 w-px shrink-0 bg-border" />
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-9 shrink-0",
              canvas.colorPicking && "bg-accent text-primary",
            )}
            onClick={toggleColorPicking}
            disabled={!hasImage}
            aria-label={t("lightbox.colorPicker.pick")}
            aria-pressed={canvas.colorPicking}
            title={t("lightbox.colorPicker.pickHint")}
          >
            <Pipette />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-9 shrink-0",
              canvas.colorAnalysisOpen && "bg-accent text-primary",
            )}
            onClick={toggleColorAnalysis}
            disabled={!hasImage}
            aria-label={t("lightbox.colorAnalysis.button")}
            aria-pressed={canvas.colorAnalysisOpen}
            title={t("lightbox.colorAnalysis.button")}
          >
            <Palette />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-9 shrink-0",
              panel === "color" &&
                canvas.colorPanelOpen &&
                "bg-accent text-primary",
            )}
            onClick={openColorPanel}
            disabled={!hasImage}
            aria-label={t("lightbox.colorPicker.title")}
            title={t("lightbox.colorPicker.title")}
          >
            <SwatchBook />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-9 shrink-0",
              panel === "info" && "bg-accent text-primary",
            )}
            onClick={openInfo}
            aria-label={t("preview.workspace.info")}
            title={t("preview.workspace.info")}
          >
            <Info />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-9 shrink-0",
              panel === "generation" &&
                generationView === "ai" &&
                "bg-accent text-primary",
            )}
            onClick={() => showGeneration("ai")}
            disabled={!hasImage}
            aria-label={t("ariaLabels.viewAiMetadata")}
            title={t("ariaLabels.viewAiMetadata")}
          >
            <Sparkles />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "size-9 shrink-0",
              panel === "generation" &&
                generationView === "exif" &&
                "bg-accent text-primary",
            )}
            onClick={() => showGeneration("exif")}
            disabled={!hasImage || !activeImageSupportsExif}
            aria-label={t("ariaLabels.viewExif")}
            title={
              activeImageSupportsExif
                ? t("ariaLabels.viewExif")
                : t("lightbox.exifOnlyJpgTiff")
            }
          >
            <FileSearch />
          </Button>
        </div>

        <PreviewFilmstrip
          images={images}
          activeIndex={activeIndex}
          title={work.title}
          publicMode={publicMode}
          onSelect={selectImage}
        />

        <nav
          className="grid h-14 shrink-0 grid-cols-3 border-t border-border bg-background pb-[env(safe-area-inset-bottom)]"
          aria-label={t("preview.title")}
        >
          {bottomTabs.map((tab) => {
            const Icon = tab.icon;
            const active = panel === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                className={cn(
                  "flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-[10px] text-muted-foreground",
                  active && "bg-accent text-primary",
                )}
                aria-pressed={active}
                onClick={() => {
                  if (tab.key === "info") openInfo();
                  else if (tab.key === "color") openColorPanel();
                  else showGeneration("ai");
                }}
              >
                <Icon className="size-4 shrink-0" />
                <span className="max-w-full truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </main>

      <MobileBottomSheet
        open={panel !== null}
        onClose={closePanel}
        title={sheetTitle}
        fullHeight={panel === "color"}
      >
        {panel === "info" && (
          <div className="max-h-[75dvh] overflow-y-auto">
            <MobileWorkInfoPanel
              work={work}
              images={images}
              activeImage={activeImage}
              activeIndex={activeIndex}
              publicMode={publicMode}
              downloading={downloading}
              onDownload={() => void handleDownload()}
            />
          </div>
        )}

        {panel === "color" && (
          <div className="max-h-[75dvh] overflow-y-auto p-3">
            {canvas.colorAnalysisOpen ? (
              <ColorAnalysisPanel
                image={canvas.imageRef.current}
                analysisKey={canvas.imageLoadVersion}
                frameLabel={canvas.frameModeLabel}
                className={embeddedColorPanelClass}
                onClose={() => canvas.setColorAnalysisOpen(false)}
              />
            ) : canvas.colorPanelOpen && canvas.pickedColor ? (
              <ColorPickerPanel
                baseColor={canvas.pickedColor}
                pixel={canvas.pickedPixel}
                frameLabel={canvas.pickerFrameLabel}
                className={embeddedColorPanelClass}
                onChange={canvas.setPickedColor}
                onClose={() => canvas.setColorPanelOpen(false)}
              />
            ) : (
              <div className="space-y-4 px-3 py-8 text-center">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t("preview.workspace.colorHint")}
                </p>
                <div className="flex justify-center gap-2">
                  <Button
                    variant="outline"
                    disabled={!hasImage}
                    onClick={toggleColorPicking}
                  >
                    <Pipette />
                    {t("lightbox.colorPicker.pick")}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={!hasImage}
                    onClick={toggleColorAnalysis}
                  >
                    <Palette />
                    {t("lightbox.colorAnalysis.button")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {panel === "generation" && (
          <div className="flex h-[65dvh] min-h-0 flex-col">
            <GenerationPanel
              workId={work.id}
              image={activeImage}
              publicMode={publicMode}
              view={generationView}
              exifRequest={exifRequest}
              exifCache={exifCache}
              onViewChange={showGeneration}
            />
          </div>
        )}
      </MobileBottomSheet>
    </div>
  );
}

export default MobileWorkPreview;
