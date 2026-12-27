import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSearch,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  Palette,
  Pipette,
  RotateCcw,
  ScanLine,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PreviewToolbarProps {
  title: string;
  activeIndex: number;
  imageCount: number;
  pixelScale: number;
  hasImage: boolean;
  hasAIMetadata: boolean;
  supportsExif: boolean;
  publicMode: boolean;
  downloading: boolean;
  colorPicking: boolean;
  colorAnalysisOpen: boolean;
  inspectorOpen: boolean;
  focusMode: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onActualPixels: () => void;
  onReset: () => void;
  onToggleColorPicking: () => void;
  onToggleColorAnalysis: () => void;
  onShowAIMetadata: () => void;
  onShowExif: () => void;
  onDownloadActive: () => void;
  onToggleInspector: () => void;
  onToggleFocus: () => void;
}

function ToolDivider() {
  return <div className="mx-1 h-5 w-px shrink-0 bg-border" />;
}

export function PreviewToolbar({
  title,
  activeIndex,
  imageCount,
  pixelScale,
  hasImage,
  hasAIMetadata,
  supportsExif,
  publicMode,
  downloading,
  colorPicking,
  colorAnalysisOpen,
  inspectorOpen,
  focusMode,
  onPrevious,
  onNext,
  onZoomIn,
  onZoomOut,
  onActualPixels,
  onReset,
  onToggleColorPicking,
  onToggleColorAnalysis,
  onShowAIMetadata,
  onShowExif,
  onDownloadActive,
  onToggleInspector,
  onToggleFocus,
}: PreviewToolbarProps) {
  const { t } = useTranslation();
  const iconClass = "size-8 shrink-0";

  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b border-border bg-background px-2">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onPrevious}
          disabled={!hasImage || activeIndex === 0}
          aria-label={t("lightbox.prev")}
          title={t("lightbox.prev")}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onNext}
          disabled={!hasImage || activeIndex >= imageCount - 1}
          aria-label={t("lightbox.next")}
          title={t("lightbox.next")}
        >
          <ChevronRight />
        </Button>
        <span className="shrink-0 px-1 font-mono text-[11px] text-muted-foreground tabular-nums">
          {hasImage ? `${activeIndex + 1} / ${imageCount}` : `0 / ${imageCount}`}
        </span>
        <span className="hidden max-w-64 truncate px-2 text-sm font-medium lg:block">
          {title}
        </span>

        <ToolDivider />
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onZoomOut}
          disabled={!hasImage}
          aria-label={t("lightbox.zoomOut")}
          title={t("lightbox.zoomOut")}
        >
          <ZoomOut />
        </Button>
        <button
          type="button"
          className="h-8 min-w-14 shrink-0 rounded px-1 font-mono text-xs text-muted-foreground tabular-nums hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
          onClick={onActualPixels}
          disabled={!hasImage}
          title={t("preview.workspace.actualPixels")}
        >
          {Math.round(pixelScale * 100)}%
        </button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onZoomIn}
          disabled={!hasImage}
          aria-label={t("lightbox.zoomIn")}
          title={t("lightbox.zoomIn")}
        >
          <ZoomIn />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onActualPixels}
          disabled={!hasImage}
          aria-label={t("preview.workspace.actualPixels")}
          title={t("preview.workspace.actualPixels")}
        >
          <ScanLine />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onReset}
          disabled={!hasImage}
          aria-label={t("lightbox.reset")}
          title={t("lightbox.reset")}
        >
          <RotateCcw />
        </Button>

        <ToolDivider />
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(iconClass, colorPicking && "bg-accent text-primary")}
          onClick={onToggleColorPicking}
          disabled={!hasImage}
          aria-label={t("lightbox.colorPicker.pick")}
          title={t("lightbox.colorPicker.pickHint")}
        >
          <Pipette />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(iconClass, colorAnalysisOpen && "bg-accent text-primary")}
          onClick={onToggleColorAnalysis}
          disabled={!hasImage}
          aria-label={t("lightbox.colorAnalysis.button")}
          title={t("lightbox.colorAnalysis.button")}
        >
          <Palette />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onShowAIMetadata}
          disabled={!hasAIMetadata}
          aria-label={t("ariaLabels.viewAiMetadata")}
          title={
            hasAIMetadata
              ? t("ariaLabels.viewAiMetadata")
              : t("lightbox.noAIMetadata")
          }
        >
          <Sparkles />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onShowExif}
          disabled={!hasImage || !supportsExif}
          aria-label={t("ariaLabels.viewExif")}
          title={
            supportsExif
              ? t("ariaLabels.viewExif")
              : t("lightbox.exifOnlyJpgTiff")
          }
        >
          <FileSearch />
        </Button>
        {!publicMode && (
          <Button
            variant="ghost"
            size="icon-sm"
            className={iconClass}
            onClick={onDownloadActive}
            disabled={!hasImage || downloading}
            aria-label={t("ariaLabels.downloadOriginal")}
            title={t("ariaLabels.downloadOriginal")}
          >
            <Download />
          </Button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 border-l border-border pl-1">
        <Button
          variant="ghost"
          size="icon-sm"
          className={iconClass}
          onClick={onToggleFocus}
          aria-label={
            focusMode
              ? t("preview.workspace.exitFocus")
              : t("preview.workspace.focus")
          }
          title={
            focusMode
              ? t("preview.workspace.exitFocus")
              : t("preview.workspace.focus")
          }
        >
          {focusMode ? <Minimize2 /> : <Maximize2 />}
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className={cn(iconClass, inspectorOpen && "bg-accent")}
          onClick={onToggleInspector}
          aria-label={t("preview.workspace.toggleInspector")}
          title={t("preview.workspace.toggleInspector")}
        >
          {inspectorOpen ? <PanelRightClose /> : <PanelRightOpen />}
        </Button>
      </div>
    </header>
  );
}
