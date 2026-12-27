import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useTranslation } from "react-i18next";

import {
  createAnimationDecoder,
  decodeFrameToBlobUrl,
  sniffAnimatedType,
  type ImageDecoderLike,
} from "@/lib/animation";
import { rgbaToHsva, type HSVA } from "@/lib/color";
import type { Image } from "@/types/api";
import type { DisplaySource, PreviewImageMetrics } from "./types";

const MAX_PIXEL_SCALE = 64;
const GRID_PIXEL_SCALE = 5;
const FALLBACK_MAX_ZOOM = 64;
const FRAME_CACHE_LIMIT = 20;

interface UsePreviewCanvasOptions {
  activeImage?: Image;
  activeDisplay: DisplaySource | null;
  activeIndex: number;
  alt: string;
}

export function usePreviewCanvas({
  activeImage,
  activeDisplay,
  activeIndex,
  alt,
}: UsePreviewCanvasOptions) {
  const { t } = useTranslation();
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [imageMetrics, setImageMetrics] =
    useState<PreviewImageMetrics | null>(null);
  const [imageLoadVersion, setImageLoadVersion] = useState(0);
  const [colorPicking, setColorPicking] = useState(false);
  const [colorPanelOpen, setColorPanelOpen] = useState(false);
  const [colorAnalysisOpen, setColorAnalysisOpen] = useState(false);
  const [pickedColor, setPickedColor] = useState<HSVA | null>(null);
  const [pickedPixel, setPickedPixel] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [animationInfo, setAnimationInfo] = useState<{
    frameCount: number;
  } | null>(null);
  const [frameMode, setFrameMode] = useState<"play" | "frame">("play");
  const [frameIndex, setFrameIndex] = useState(0);
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [frameDurationMs, setFrameDurationMs] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const pixelGridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const samplingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageMetricsRef = useRef<PreviewImageMetrics | null>(null);
  const zoomRef = useRef(zoom);
  const offsetRef = useRef(offset);
  const colorPickingRef = useRef(colorPicking);
  const colorPanelOpenRef = useRef(colorPanelOpen);
  const colorAnalysisOpenRef = useRef(colorAnalysisOpen);
  const dragStart = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);
  const pendingOffset = useRef({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);
  const pinchStartOffsetRef = useRef({ x: 0, y: 0 });
  const pinchStartCenterRef = useRef({ x: 0, y: 0 });
  const animationDecoderRef = useRef<ImageDecoderLike | null>(null);
  const frameCacheRef = useRef<Map<number, string>>(new Map());
  const animationTokenRef = useRef(0);
  const detectedSourceRef = useRef<string | null>(null);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);
  useEffect(() => {
    imageMetricsRef.current = imageMetrics;
  }, [imageMetrics]);
  useEffect(() => {
    colorPickingRef.current = colorPicking;
  }, [colorPicking]);
  useEffect(() => {
    colorPanelOpenRef.current = colorPanelOpen;
  }, [colorPanelOpen]);
  useEffect(() => {
    colorAnalysisOpenRef.current = colorAnalysisOpen;
  }, [colorAnalysisOpen]);

  const getMaxZoom = (metrics: PreviewImageMetrics | null): number => {
    if (!metrics || metrics.displayW <= 0 || metrics.naturalW <= 0) {
      return FALLBACK_MAX_ZOOM;
    }
    return Math.max(1, (MAX_PIXEL_SCALE * metrics.naturalW) / metrics.displayW);
  };

  const clampZoom = (
    value: number,
    metrics: PreviewImageMetrics | null = imageMetricsRef.current,
  ): number => Math.min(getMaxZoom(metrics), Math.max(1, value));

  const readImageMetrics = (
    img: HTMLImageElement,
  ): PreviewImageMetrics | null => {
    if (
      !img.naturalWidth ||
      !img.naturalHeight ||
      !img.clientWidth ||
      !img.clientHeight
    ) {
      return null;
    }
    return {
      naturalW: img.naturalWidth,
      naturalH: img.naturalHeight,
      displayW: img.clientWidth,
      displayH: img.clientHeight,
    };
  };

  const resetTransform = (): void => {
    setZoom(1);
    zoomRef.current = 1;
    setOffset({ x: 0, y: 0 });
    offsetRef.current = { x: 0, y: 0 };
  };

  const clearPointerState = (): void => {
    activePointersRef.current.clear();
    pinchStartDistanceRef.current = null;
    setDragging(false);
  };

  const closeColorFeatures = (): void => {
    setColorPicking(false);
    setColorPanelOpen(false);
    setColorAnalysisOpen(false);
  };

  const resetAnimation = (): void => {
    animationTokenRef.current += 1;
    animationDecoderRef.current?.close();
    animationDecoderRef.current = null;
    for (const url of frameCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    frameCacheRef.current.clear();
    setAnimationInfo(null);
    setFrameMode("play");
    setFrameIndex(0);
    setFrameSrc(null);
    setFrameDurationMs(0);
  };

  const detectAnimation = async (img: HTMLImageElement): Promise<void> => {
    resetAnimation();
    const token = animationTokenRef.current;
    try {
      const resp = await fetch(img.src);
      const buffer = await resp.arrayBuffer();
      const type = sniffAnimatedType(buffer);
      if (!type) return;
      const decoder = await createAnimationDecoder(buffer, type);
      if (!decoder) return;
      if (token !== animationTokenRef.current) {
        decoder.close();
        return;
      }
      const count = decoder.tracks.selectedTrack.frameCount;
      if (count > 1) {
        animationDecoderRef.current = decoder;
        setAnimationInfo({ frameCount: count });
      } else {
        decoder.close();
      }
    } catch {
      // Animation probing is optional; unsupported images remain static.
    }
  };

  const handleImageLoad = (img: HTMLImageElement): void => {
    imageRef.current = img;
    setImageMetrics(readImageMetrics(img));
    setImageLoadVersion((version) => version + 1);

    // A decoded frame has its own URL but must not restart animation detection.
    const sourceKey = activeDisplay
      ? `${activeDisplay.variant}:${activeDisplay.path}`
      : "";
    if (sourceKey !== detectedSourceRef.current) {
      detectedSourceRef.current = sourceKey;
      void detectAnimation(img);
    }
  };

  const frameCount = animationInfo?.frameCount ?? 0;
  const isAnimated = frameCount > 1;

  const showFrame = async (index: number): Promise<void> => {
    const decoder = animationDecoderRef.current;
    if (!decoder) return;
    const token = animationTokenRef.current;
    const cached = frameCacheRef.current.get(index);
    if (cached) {
      setFrameSrc(cached);
      return;
    }
    try {
      const { blobUrl, durationMs } = await decodeFrameToBlobUrl(decoder, index);
      if (token !== animationTokenRef.current) {
        URL.revokeObjectURL(blobUrl);
        return;
      }
      const cache = frameCacheRef.current;
      cache.set(index, blobUrl);
      if (cache.size > FRAME_CACHE_LIMIT) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) {
          const oldestUrl = cache.get(oldest);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          cache.delete(oldest);
        }
      }
      setFrameSrc(blobUrl);
      setFrameDurationMs(durationMs);
    } catch {
      // Keep the last successfully decoded frame visible.
    }
  };

  useEffect(() => {
    if (frameMode === "frame" && isAnimated) {
      void showFrame(frameIndex);
    } else {
      setFrameSrc(null);
    }
  }, [frameMode, frameIndex, isAnimated]);

  useEffect(() => {
    imageRef.current = null;
    setImageMetrics(null);
    detectedSourceRef.current = null;
    resetTransform();
    clearPointerState();
    closeColorFeatures();
    resetAnimation();
  }, [activeImage?.id, activeIndex]);

  useEffect(() => {
    return () => {
      animationTokenRef.current += 1;
      animationDecoderRef.current?.close();
      animationDecoderRef.current = null;
      for (const url of frameCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      frameCacheRef.current.clear();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const pixelScale =
    imageMetrics && imageMetrics.displayW > 0
      ? (zoom * imageMetrics.displayW) / imageMetrics.naturalW
      : zoom;
  const showPixelGrid = imageMetrics !== null && pixelScale >= GRID_PIXEL_SCALE;

  // Draw the image and its grid in device pixels so the 5px threshold stays sharp at any DPR.
  useLayoutEffect(() => {
    if (!showPixelGrid || !imageMetrics) return;
    const canvas = pixelGridCanvasRef.current;
    const stage = stageRef.current;
    const img = imageRef.current;
    if (!canvas || !stage || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = (): void => {
      const dpr = window.devicePixelRatio || 1;
      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      const pixelW = Math.round(stageW * dpr);
      const pixelH = Math.round(stageH * dpr);
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      canvas.style.width = `${stageW}px`;
      canvas.style.height = `${stageH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, stageW, stageH);

      const rect = img.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const left = rect.left - stageRect.left;
      const top = rect.top - stageRect.top;
      const line = 1 / dpr;
      const snap = (value: number): number =>
        Math.round(value * dpr) / dpr;
      const drawLeft = snap(left);
      const drawTop = snap(top);
      const drawW = snap(rect.width);
      const drawH = snap(rect.height);
      const cellW = drawW / imageMetrics.naturalW;
      const cellH = drawH / imageMetrics.naturalH;
      if (cellW < 1 || cellH < 1) return;

      const clipLeft = Math.max(0, drawLeft);
      const clipTop = Math.max(0, drawTop);
      const clipRight = Math.min(stageW, drawLeft + drawW);
      const clipBottom = Math.min(stageH, drawTop + drawH);
      if (clipRight <= clipLeft || clipBottom <= clipTop) return;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, drawLeft, drawTop, drawW, drawH);

      const verticalLines: number[] = [];
      const iStart = Math.max(0, Math.ceil((clipLeft - drawLeft) / cellW));
      const iEnd = Math.floor((clipRight - drawLeft) / cellW);
      for (let i = iStart; i <= iEnd; i += 1) {
        verticalLines.push(snap(drawLeft + i * cellW));
      }
      const horizontalLines: number[] = [];
      const jStart = Math.max(0, Math.ceil((clipTop - drawTop) / cellH));
      const jEnd = Math.floor((clipBottom - drawTop) / cellH);
      for (let j = jStart; j <= jEnd; j += 1) {
        horizontalLines.push(snap(drawTop + j * cellH));
      }

      for (const color of ["rgba(0,0,0,0.35)", "rgba(255,255,255,0.35)"]) {
        ctx.fillStyle = color;
        for (const x of verticalLines) {
          ctx.fillRect(x, clipTop, line, clipBottom - clipTop);
        }
        for (const y of horizontalLines) {
          ctx.fillRect(clipLeft, y, clipRight - clipLeft, line);
        }
      }
    };

    if (isAnimated && frameMode === "play") {
      let raf = 0;
      const loop = (): void => {
        draw();
        raf = requestAnimationFrame(loop);
      };
      window.addEventListener("resize", draw);
      raf = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", draw);
      };
    }

    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [
    showPixelGrid,
    imageMetrics,
    imageLoadVersion,
    zoom,
    offset,
    frameMode,
    isAnimated,
  ]);

  // Native non-passive wheel handling keeps zoom centered on the mouse.
  useEffect(() => {
    if (!activeDisplay) return;
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const currentZoom = zoomRef.current;
      const nextZoom = clampZoom(
        currentZoom * (event.deltaY > 0 ? 1 / 1.15 : 1.15),
      );
      if (nextZoom === currentZoom) return;
      const rect = stage.getBoundingClientRect();
      const point = {
        x: event.clientX - (rect.left + rect.width / 2),
        y: event.clientY - (rect.top + rect.height / 2),
      };
      const currentOffset = offsetRef.current;
      const ratio = nextZoom / currentZoom;
      const nextOffset = {
        x: point.x - (point.x - currentOffset.x) * ratio,
        y: point.y - (point.y - currentOffset.y) * ratio,
      };
      zoomRef.current = nextZoom;
      offsetRef.current = nextOffset;
      setZoom(nextZoom);
      setOffset(nextOffset);
    };
    const updateMetrics = (): void => {
      const img = imageRef.current;
      if (img) setImageMetrics(readImageMetrics(img));
    };
    const resizeObserver = new ResizeObserver(updateMetrics);
    resizeObserver.observe(stage);
    stage.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", updateMetrics);
    return () => {
      resizeObserver.disconnect();
      stage.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", updateMetrics);
    };
  }, [Boolean(activeDisplay), activeImage?.id]);

  const handlePickColor = (clientX: number, clientY: number): void => {
    const img = imageRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    const rect = img.getBoundingClientRect();
    const nx = Math.floor(
      ((clientX - rect.left) / rect.width) * img.naturalWidth,
    );
    const ny = Math.floor(
      ((clientY - rect.top) / rect.height) * img.naturalHeight,
    );
    if (nx < 0 || ny < 0 || nx >= img.naturalWidth || ny >= img.naturalHeight) {
      return;
    }

    let canvas = samplingCanvasRef.current;
    if (!canvas) {
      canvas = document.createElement("canvas");
      samplingCanvasRef.current = canvas;
    }
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(nx, ny, 1, 1).data;
    setPickedColor(
      rgbaToHsva({ r: data[0], g: data[1], b: data[2], a: data[3] / 255 }),
    );
    setPickedPixel({ x: nx, y: ny });
    setColorPanelOpen(true);
    setColorAnalysisOpen(false);
    setColorPicking(false);
  };

  const getPointerMetrics = (pointers: { x: number; y: number }[]) => {
    const [p1, p2] = pointers;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return {
      distance: Math.hypot(dx, dy),
      center: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea, [role='button']")) {
      return;
    }
    event.preventDefault();
    if (colorPickingRef.current) {
      handlePickColor(event.clientX, event.clientY);
      return;
    }
    activePointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    event.currentTarget.setPointerCapture(event.pointerId);
    const pointers = Array.from(activePointersRef.current.values());
    if (pointers.length === 1) {
      setDragging(true);
      dragStart.current = {
        x: event.clientX - offsetRef.current.x,
        y: event.clientY - offsetRef.current.y,
      };
      pinchStartDistanceRef.current = null;
      return;
    }
    if (pointers.length === 2) {
      const { distance, center } = getPointerMetrics(pointers);
      pinchStartDistanceRef.current = distance;
      pinchStartZoomRef.current = zoomRef.current;
      pinchStartOffsetRef.current = offsetRef.current;
      pinchStartCenterRef.current = center;
      setDragging(false);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!activePointersRef.current.has(event.pointerId)) return;
    activePointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const pointers = Array.from(activePointersRef.current.values());
    if (pointers.length === 2 && pinchStartDistanceRef.current) {
      const { distance, center } = getPointerMetrics(pointers);
      const scale = distance / pinchStartDistanceRef.current;
      const nextZoom = clampZoom(pinchStartZoomRef.current * scale);
      const nextOffset = {
        x:
          pinchStartOffsetRef.current.x +
          (center.x - pinchStartCenterRef.current.x),
        y:
          pinchStartOffsetRef.current.y +
          (center.y - pinchStartCenterRef.current.y),
      };
      zoomRef.current = nextZoom;
      offsetRef.current = nextOffset;
      setZoom(nextZoom);
      setOffset(nextOffset);
      return;
    }
    if (!dragging) return;
    pendingOffset.current = {
      x: event.clientX - dragStart.current.x,
      y: event.clientY - dragStart.current.y,
    };
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        offsetRef.current = pendingOffset.current;
        setOffset(pendingOffset.current);
        rafRef.current = null;
      });
    }
  };

  const releasePointer = (event: ReactPointerEvent<HTMLDivElement>): void => {
    activePointersRef.current.delete(event.pointerId);
    const pointers = Array.from(activePointersRef.current.values());
    if (pointers.length === 1) {
      const [point] = pointers;
      setDragging(true);
      dragStart.current = {
        x: point.x - offsetRef.current.x,
        y: point.y - offsetRef.current.y,
      };
      pinchStartDistanceRef.current = null;
      return;
    }
    setDragging(false);
    pinchStartDistanceRef.current = null;
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>): void => {
    activePointersRef.current.delete(event.pointerId);
    if (activePointersRef.current.size === 0) {
      setDragging(false);
      pinchStartDistanceRef.current = null;
    }
  };

  const zoomIn = (): void => {
    const next = clampZoom(zoomRef.current * 1.5);
    zoomRef.current = next;
    setZoom(next);
  };
  const zoomOut = (): void => {
    const next = clampZoom(zoomRef.current / 1.5);
    zoomRef.current = next;
    setZoom(next);
  };
  const showActualPixels = (): void => {
    const metrics = imageMetricsRef.current;
    if (!metrics) return;
    const next = clampZoom(metrics.naturalW / metrics.displayW, metrics);
    zoomRef.current = next;
    setZoom(next);
    setOffset({ x: 0, y: 0 });
    offsetRef.current = { x: 0, y: 0 };
  };

  const dismissColorLayer = (): boolean => {
    if (colorPickingRef.current) {
      setColorPicking(false);
      return true;
    }
    if (colorPanelOpenRef.current) {
      setColorPanelOpen(false);
      return true;
    }
    if (colorAnalysisOpenRef.current) {
      setColorAnalysisOpen(false);
      return true;
    }
    return false;
  };

  const frameModeLabel =
    isAnimated && frameMode === "frame"
      ? t("lightbox.animation.frameLabel", {
          index: frameIndex + 1,
          total: frameCount,
        })
      : undefined;
  const pickerFrameLabel = isAnimated
    ? (frameModeLabel ?? t("lightbox.animation.currentFrame"))
    : undefined;

  return {
    alt,
    stageRef,
    imageRef,
    pixelGridCanvasRef,
    imageLoadVersion,
    imageMetrics,
    pixelScale,
    showPixelGrid,
    zoom,
    offset,
    dragging,
    colorPicking,
    colorPanelOpen,
    colorAnalysisOpen,
    pickedColor,
    pickedPixel,
    pickerFrameLabel,
    frameModeLabel,
    isAnimated,
    frameCount,
    frameMode,
    frameIndex,
    frameSrc,
    frameDurationMs,
    setColorPicking,
    setColorPanelOpen,
    setColorAnalysisOpen,
    setPickedColor,
    setFrameMode,
    setFrameIndex,
    handleImageLoad,
    handlePickColor,
    onPointerDown,
    onPointerMove,
    onPointerUp: releasePointer,
    onPointerCancel,
    onLostPointerCapture: onPointerCancel,
    onDragStart: (event: React.DragEvent<HTMLDivElement>) =>
      event.preventDefault(),
    zoomIn,
    zoomOut,
    resetTransform,
    showActualPixels,
    closeColorFeatures,
    dismissColorLayer,
  };
}

export type PreviewCanvasController = ReturnType<typeof usePreviewCanvas>;
