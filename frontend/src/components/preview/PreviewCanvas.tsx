import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

import { AuthImage } from "@/components/AuthImage";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Image } from "@/types/api";
import type { DisplaySource } from "./types";
import type { PreviewCanvasController } from "./usePreviewCanvas";

interface PreviewCanvasProps {
  controller: PreviewCanvasController;
  activeImage?: Image;
  activeDisplay: DisplaySource | null;
  publicMode: boolean;
  title: string;
  activeIndex: number;
  imageCount: number;
  onPrevious: () => void;
  onNext: () => void;
}

export function PreviewCanvas({
  controller: canvas,
  activeImage,
  activeDisplay,
  publicMode,
  title,
  activeIndex,
  imageCount,
  onPrevious,
  onNext,
}: PreviewCanvasProps) {
  const { t } = useTranslation();

  if (!activeImage || !activeDisplay) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-muted/30 text-sm text-muted-foreground">
        {t("preview.noImages")}
      </div>
    );
  }

  return (
    <div
      ref={canvas.stageRef}
      className={cn(
        "image-checker relative min-h-0 flex-1 touch-none select-none overflow-hidden",
        canvas.colorPicking
          ? "cursor-crosshair"
          : canvas.dragging
            ? "cursor-grabbing"
            : "cursor-grab",
      )}
      onDragStart={canvas.onDragStart}
      onPointerDown={canvas.onPointerDown}
      onPointerMove={canvas.onPointerMove}
      onPointerUp={canvas.onPointerUp}
      onPointerCancel={canvas.onPointerCancel}
      onLostPointerCapture={canvas.onLostPointerCapture}
    >
      <div className="absolute inset-4 flex items-center justify-center">
        <div
          className="flex h-full w-full items-center justify-center will-change-transform"
          style={{
            transform: `translate(${canvas.offset.x}px, ${canvas.offset.y}px) scale(${canvas.zoom})`,
          }}
        >
          <AuthImage
            path={activeDisplay.path}
            alt={title}
            variant={activeDisplay.variant}
            publicAccess={publicMode}
            src={
              canvas.frameMode === "frame" && canvas.frameSrc
                ? canvas.frameSrc
                : undefined
            }
            className="pointer-events-none block max-h-full max-w-full select-none object-contain"
            style={{
              visibility: canvas.showPixelGrid ? "hidden" : undefined,
              imageRendering: canvas.pixelScale >= 5 ? "pixelated" : "auto",
            }}
            onLoad={canvas.handleImageLoad}
          />
        </div>
      </div>

      {canvas.showPixelGrid && (
        <canvas
          ref={canvas.pixelGridCanvasRef}
          className="pointer-events-none absolute inset-0"
        />
      )}

      <div className="pointer-events-none absolute left-3 top-3 rounded bg-black/65 px-2 py-1 font-mono text-[11px] text-white/75 shadow-sm">
        P{activeIndex + 1} · {canvas.imageMetrics?.naturalW ?? activeImage.width} ×{" "}
        {canvas.imageMetrics?.naturalH ?? activeImage.height}
      </div>

      <Button
        variant="ghost"
        size="icon"
        onClick={onPrevious}
        disabled={activeIndex === 0}
        className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/45 text-white hover:bg-black/70 hover:text-white disabled:opacity-20"
        aria-label={t("lightbox.prev")}
        title={t("lightbox.prev")}
      >
        <ChevronLeft />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={onNext}
        disabled={activeIndex >= imageCount - 1}
        className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/45 text-white hover:bg-black/70 hover:text-white disabled:opacity-20"
        aria-label={t("lightbox.next")}
        title={t("lightbox.next")}
      >
        <ChevronRight />
      </Button>

      <div className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/65 px-2.5 py-1 text-xs text-white/85 tabular-nums">
        {Math.round(canvas.pixelScale * 100)}%
      </div>

      {canvas.isAnimated && (
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-xs text-white shadow-lg">
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-white hover:bg-white/20 hover:text-white"
            onClick={() =>
              canvas.setFrameMode((mode) =>
                mode === "play" ? "frame" : "play",
              )
            }
            aria-label={
              canvas.frameMode === "play"
                ? t("lightbox.animation.frameByFrame")
                : t("lightbox.animation.play")
            }
            title={
              canvas.frameMode === "play"
                ? t("lightbox.animation.frameByFrame")
                : t("lightbox.animation.play")
            }
          >
            {canvas.frameMode === "play" ? <Pause /> : <Play />}
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-white hover:bg-white/20 hover:text-white"
            onClick={() =>
              canvas.setFrameIndex((index) => Math.max(0, index - 1))
            }
            disabled={canvas.frameMode === "play" || canvas.frameIndex === 0}
            aria-label={t("lightbox.animation.prevFrame")}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-16 text-center tabular-nums">
            {canvas.frameMode === "frame"
              ? `${canvas.frameIndex + 1} / ${canvas.frameCount}`
              : t("lightbox.animation.playing")}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            className="text-white hover:bg-white/20 hover:text-white"
            onClick={() =>
              canvas.setFrameIndex((index) =>
                Math.min(canvas.frameCount - 1, index + 1),
              )
            }
            disabled={
              canvas.frameMode === "play" ||
              canvas.frameIndex >= canvas.frameCount - 1
            }
            aria-label={t("lightbox.animation.nextFrame")}
          >
            <ChevronRight />
          </Button>
          {canvas.frameMode === "frame" && canvas.frameDurationMs > 0 && (
            <span className="text-white/60 tabular-nums">
              {Math.round(canvas.frameDurationMs)}ms
            </span>
          )}
        </div>
      )}
    </div>
  );
}
