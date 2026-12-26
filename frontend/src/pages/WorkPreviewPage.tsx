import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AdminLayout } from "@/components/AdminLayout";
import { AuthImage } from "@/components/AuthImage";
import { ColorPickerPanel } from "@/components/ColorPickerPanel";
import { ColorAnalysisPanel } from "@/components/ColorAnalysisPanel";
import { rgbaToHsva, type HSVA } from "@/lib/color";
import {
  createAnimationDecoder,
  decodeFrameToBlobUrl,
  sniffAnimatedType,
  type ImageDecoderLike,
} from "@/lib/animation";
import { collectionService, workService } from "@/services";
import type { Collection, Image, ImageExifInfo, Tag, Work } from "@/types/api";
import { useAuthStore } from "@/stores";
import {
  Star,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Check,
  Pencil,
  Trash2,
  Link2,
  Copy,
  Download,
  FileSearch,
  Sparkles,
  Pipette,
  Palette,
  Play,
  Pause,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type WorkDetail = Work & {
  images?: Image[];
  tags?: Tag[];
};

function formatDateTime(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function normalizePublicImagePath(
  path: string,
  kind: "thumbnail" | "original" | "transcoded",
) {
  if (!path) return "";
  let cleaned = path.startsWith("/") ? path.slice(1) : path;
  const prefixMap: Record<typeof kind, string> = {
    thumbnail: "uploads/thumbnails/",
    original: "uploads/originals/",
    transcoded: "uploads/transcoded/",
  };
  const prefix = prefixMap[kind];
  if (cleaned.startsWith(prefix)) {
    cleaned = cleaned.slice(prefix.length);
  }
  const apiPrefixMap: Record<typeof kind, string> = {
    thumbnail: "/api/public/images/thumbnails",
    original: "/api/public/images/originals",
    transcoded: "/api/public/images/transcoded",
  };
  const apiPrefix = apiPrefixMap[kind];
  return `${apiPrefix}/${cleaned}`;
}

function resolveDisplaySource(img: Image): {
  path: string;
  variant: "original" | "thumbnail" | "transcoded";
} {
  if (img.transcoded_path) {
    return { path: img.transcoded_path, variant: "transcoded" };
  }
  if (img.original_path) {
    return { path: img.original_path, variant: "original" };
  }
  return { path: img.thumbnail_path, variant: "thumbnail" };
}

function supportsExifByOriginalPath(path?: string): boolean {
  if (!path) return false;
  const cleaned = path.toLowerCase();
  return (
    cleaned.endsWith(".jpg") ||
    cleaned.endsWith(".jpeg") ||
    cleaned.endsWith(".tif") ||
    cleaned.endsWith(".tiff")
  );
}

type LightboxImageMetrics = {
  naturalW: number;
  naturalH: number;
  displayW: number;
  displayH: number;
};

const MAX_PIXEL_SCALE = 64;
const GRID_PIXEL_SCALE = 5;
const FALLBACK_MAX_ZOOM = 64;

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
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const [loading, setLoading] = useState(true);
  const [work, setWork] = useState<WorkDetail | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<number[]>(
    [],
  );
  const [initialSelectedCollectionIds, setInitialSelectedCollectionIds] =
    useState<number[]>([]);
  const [addingToCollection, setAddingToCollection] = useState(false);
  const [collectionError, setCollectionError] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [exifPanelOpen, setExifPanelOpen] = useState(false);
  const [exifLoading, setExifLoading] = useState(false);
  const [exifError, setExifError] = useState("");
  const [activeExif, setActiveExif] = useState<ImageExifInfo | null>(null);
  const [exifCache, setExifCache] = useState<Record<number, ImageExifInfo>>({});
  const [aiMetadataPanelOpen, setAIMetadataPanelOpen] = useState(false);
  const [colorPicking, setColorPicking] = useState(false);
  const [colorPanelOpen, setColorPanelOpen] = useState(false);
  const [colorAnalysisOpen, setColorAnalysisOpen] = useState(false);
  const [pickedColor, setPickedColor] = useState<HSVA | null>(null);
  const [pickedPixel, setPickedPixel] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const colorPickingRef = useRef(false);
  const colorPanelOpenRef = useRef(false);
  const colorAnalysisOpenRef = useRef(false);
  const samplingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [animationInfo, setAnimationInfo] = useState<{
    frameCount: number;
  } | null>(null);
  const [frameMode, setFrameMode] = useState<"play" | "frame">("play");
  const [frameIndex, setFrameIndex] = useState(0);
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [frameDurationMs, setFrameDurationMs] = useState(0);
  const animationDecoderRef = useRef<ImageDecoderLike | null>(null);
  const frameCacheRef = useRef<Map<number, string>>(new Map());
  const animationTokenRef = useRef(0);
  const detectedSourceRef = useRef<string | null>(null);

  useEffect(() => {
    colorPickingRef.current = colorPicking;
  }, [colorPicking]);

  useEffect(() => {
    colorPanelOpenRef.current = colorPanelOpen;
  }, [colorPanelOpen]);

  useEffect(() => {
    colorAnalysisOpenRef.current = colorAnalysisOpen;
  }, [colorAnalysisOpen]);
  const dragStart = useRef({ x: 0, y: 0 });
  const lightboxStageRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingOffset = useRef({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map(),
  );
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);
  const pinchStartOffsetRef = useRef({ x: 0, y: 0 });
  const pinchStartCenterRef = useRef({ x: 0, y: 0 });
  const [imageMetrics, setImageMetrics] =
    useState<LightboxImageMetrics | null>(null);
  const [imageLoadVersion, setImageLoadVersion] = useState(0);
  const lightboxImgRef = useRef<HTMLImageElement | null>(null);
  const pixelGridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageMetricsRef = useRef<LightboxImageMetrics | null>(null);
  const zoomRef = useRef(zoom);
  const offsetRef = useRef(offset);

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
    lightboxImgRef.current = null;
    setImageMetrics(null);
  }, [lightboxIndex, lightboxOpen]);

  useEffect(() => {
    if (!workId) {
      navigate("/");
      return;
    }
    const load = async () => {
      try {
        const res = publicMode
          ? await workService.getPublic(workId)
          : await workService.get(workId);
        if (res.data.code === 0) {
          setWork(res.data.data as WorkDetail);
        }
      } catch (err) {
        console.error(t("works.loadFailed"), err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [workId, navigate, publicMode, t]);

  const handleLogout = () => {
    clearAuth();
    localStorage.removeItem("token");
    navigate("/login");
  };

  const handleDelete = async () => {
    if (!workId || publicMode) return;
    setDeleting(true);
    try {
      await workService.delete(workId);
      setDeleteDialogOpen(false);
      navigate("/");
    } catch (err) {
      console.error(t("works.deleteFailed"), err);
    } finally {
      setDeleting(false);
    }
  };

  const loadCollections = async () => {
    if (!workId) {
      return;
    }

    setCollectionsLoading(true);
    setCollectionError("");
    try {
      const [treeRes, selectedRes] = await Promise.all([
        collectionService.getTree(),
        collectionService.getByWork(workId),
      ]);

      if (treeRes.data.code !== 0) {
        setCollections([]);
        setCollectionError(treeRes.data.message || t("collections.loadFailed"));
        return;
      }

      const data = treeRes.data.data as Collection[] | { items?: Collection[] };
      const items = Array.isArray(data) ? data : (data.items ?? []);
      setCollections(items);

      if (selectedRes.data.code === 0) {
        const selectedItems = selectedRes.data.data?.items ?? [];
        const ids = selectedItems.map((item) => item.id);
        setSelectedCollectionIds(ids);
        setInitialSelectedCollectionIds(ids);
      } else {
        setSelectedCollectionIds([]);
        setInitialSelectedCollectionIds([]);
      }
    } catch (error) {
      console.error(t("collections.loadFailed"), error);
      setCollections([]);
      setCollectionError(t("collections.loadFailed"));
    } finally {
      setCollectionsLoading(false);
    }
  };

  const openAddToCollectionDialog = async () => {
    setCollectionDialogOpen(true);
    await loadCollections();
  };

  const handleAddToCollection = async () => {
    if (!work?.id) {
      return;
    }

    const toAdd = selectedCollectionIds.filter(
      (id) => !initialSelectedCollectionIds.includes(id),
    );
    const toRemove = initialSelectedCollectionIds.filter(
      (id) => !selectedCollectionIds.includes(id),
    );

    if (toAdd.length === 0 && toRemove.length === 0) {
      setCollectionDialogOpen(false);
      return;
    }

    setAddingToCollection(true);
    setCollectionError("");
    try {
      const response = await collectionService.syncByWork(work.id as number, {
        collection_ids: selectedCollectionIds,
      });
      if (response.data.code !== 0) {
        setCollectionError(
          response.data.message || t("preview.updateCollectionsFailed"),
        );
        return;
      }

      setCollectionDialogOpen(false);
      const addedCount = toAdd.length;
      const removedCount = toRemove.length;
      if (addedCount > 0 && removedCount > 0) {
        toast.success(
          t("preview.collectionsUpdatedBoth", {
            added: addedCount,
            removed: removedCount,
          }),
        );
      } else if (addedCount > 0) {
        toast.success(t("preview.collectionsAdded", { count: addedCount }));
      } else {
        toast.success(t("preview.collectionsRemoved", { count: removedCount }));
      }
    } catch (error: unknown) {
      const message =
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        typeof (error as { response?: { data?: { message?: string } } })
          .response?.data?.message === "string"
          ? (error as { response?: { data?: { message?: string } } }).response!
              .data!.message!
          : t("preview.updateCollectionsFailed");
      setCollectionError(message);
    } finally {
      setAddingToCollection(false);
    }
  };

  const hasCollectionSelectionChanged =
    selectedCollectionIds.length !== initialSelectedCollectionIds.length ||
    selectedCollectionIds.some(
      (id) => !initialSelectedCollectionIds.includes(id),
    ) ||
    initialSelectedCollectionIds.some(
      (id) => !selectedCollectionIds.includes(id),
    );

  const handleToggleCollection = (collectionId: number) => {
    setSelectedCollectionIds((prev) =>
      prev.includes(collectionId)
        ? prev.filter((id) => id !== collectionId)
        : [...prev, collectionId],
    );
  };

  const collectionDialogConfirmText = addingToCollection
    ? t("common.saving")
    : t("common.save");

  const images = useMemo(() => work?.images ?? [], [work]);
  const visibleImages = showAll ? images : images.slice(0, 1);
  const activeImage = images[lightboxIndex];
  const activeDisplay = activeImage ? resolveDisplaySource(activeImage) : null;
  const activeImageSupportsExif = supportsExifByOriginalPath(
    activeImage?.original_path,
  );
  const activeAIMetadata = activeImage?.ai_metadata;
  const previewSource = location.state as
    | {
        from?: string;
        collectionId?: number;
        collectionName?: string;
      }
    | undefined;
  const isFromCollection = previewSource?.from === "collections";
  const collectionNameFromSource =
    typeof previewSource?.collectionName === "string" &&
    previewSource.collectionName.trim() !== ""
      ? previewSource.collectionName
      : t("collections.title").replace("管理", "");
  const publicImageLinks = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return images
      .map((img) => {
        const display = resolveDisplaySource(img);
        const normalized = normalizePublicImagePath(
          display.path,
          display.variant,
        );
        if (!normalized) {
          return "";
        }
        return origin ? `${origin}${normalized}` : normalized;
      })
      .filter((item) => item !== "");
  }, [images]);

  const writeToClipboard = async (text: string) => {
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
  };

  const parseDownloadFilename = (contentDisposition?: string) => {
    if (!contentDisposition) return "";
    const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
      return decodeURIComponent(utf8Match[1]).replace(/"/g, "");
    }
    const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
    return plainMatch?.[1] ?? "";
  };

  const saveBlob = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename || "download.bin";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  };

  const handleDownload = async (imageId?: number, label?: string) => {
    if (!workId || downloading) return;
    setDownloading(true);
    try {
      const res = await workService.downloadImages(workId, imageId);
      const disposition = (res.headers as Record<string, string | undefined>)[
        "content-disposition"
      ];
      const filename =
        parseDownloadFilename(disposition) ||
        (typeof imageId === "number"
          ? `${work?.title || "work"}-${label || "image"}.bin`
          : `${work?.title || "work"}-originals.zip`);
      saveBlob(res.data, filename);
      toast.success(t("preview.downloadStarted"));
    } catch (err) {
      console.error(t("preview.downloadFailed"), err);
      toast.error(t("preview.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenExifPanel = async () => {
    if (!workId || !activeImage) return;
    if (!activeImageSupportsExif) {
      toast.error(t("preview.exifOnlyJpgTiff"));
      return;
    }

    setExifPanelOpen(true);
    setAIMetadataPanelOpen(false);
    closeColorFeatures();
    setExifError("");

    const cached = exifCache[activeImage.id];
    if (cached) {
      setActiveExif(cached);
      return;
    }

    setExifLoading(true);
    try {
      const res = publicMode
        ? await workService.getPublicImageExif(workId, activeImage.id)
        : await workService.getImageExif(workId, activeImage.id);
      if (res.data.code !== 0) {
        setExifError(res.data.message || t("preview.exifLoadFailed"));
        setActiveExif(null);
        return;
      }
      const info = res.data.data;
      setActiveExif(info);
      setExifCache((prev) => ({ ...prev, [activeImage.id]: info }));
    } catch (err) {
      console.error(t("preview.exifLoadFailed"), err);
      setExifError(t("preview.exifLoadFailed"));
      setActiveExif(null);
    } finally {
      setExifLoading(false);
    }
  };

  const frameCount = animationInfo?.frameCount ?? 0;
  const isAnimated = frameCount > 1;

  const resetAnimation = () => {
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

  const detectAnimation = async (img: HTMLImageElement) => {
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
      const frameCount = decoder.tracks.selectedTrack.frameCount;
      if (frameCount > 1) {
        animationDecoderRef.current = decoder;
        setAnimationInfo({ frameCount });
      } else {
        decoder.close();
      }
    } catch {
      // 探测失败按静态图处理
    }
  };

  const showFrame = async (index: number) => {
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
      if (cache.size > 20) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) {
          URL.revokeObjectURL(cache.get(oldest)!);
          cache.delete(oldest);
        }
      }
      setFrameSrc(blobUrl);
      setFrameDurationMs(durationMs);
    } catch {
      // 解码失败保持当前显示
    }
  };

  useEffect(() => {
    if (frameMode === "frame" && isAnimated) {
      void showFrame(frameIndex);
    } else {
      setFrameSrc(null);
    }
  }, [frameMode, frameIndex, isAnimated]);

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

  const closeColorFeatures = () => {
    setColorPicking(false);
    setColorPanelOpen(false);
    setColorAnalysisOpen(false);
  };

  const handlePickColor = (clientX: number, clientY: number) => {
    const img = lightboxImgRef.current;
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
    setAIMetadataPanelOpen(false);
    setExifPanelOpen(false);
    setColorAnalysisOpen(false);
    setColorPicking(false);
  };

  const getMaxZoom = (metrics: LightboxImageMetrics | null) => {
    if (!metrics || metrics.displayW <= 0 || metrics.naturalW <= 0) {
      return FALLBACK_MAX_ZOOM;
    }
    return Math.max(1, (MAX_PIXEL_SCALE * metrics.naturalW) / metrics.displayW);
  };

  const clampZoom = (value: number, metrics: LightboxImageMetrics | null) =>
    Math.min(getMaxZoom(metrics), Math.max(1, value));

  const readImageMetrics = (
    img: HTMLImageElement,
  ): LightboxImageMetrics | null => {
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

  const handleLightboxImageLoad = (img: HTMLImageElement) => {
    lightboxImgRef.current = img;
    setImageMetrics(readImageMetrics(img));
    setImageLoadVersion((v) => v + 1);

    // 只有原始图片源变化才重新探测动画；解码帧的 onLoad 不触发，避免重置逐帧模式
    const sourceKey = activeDisplay
      ? `${activeDisplay.variant}:${activeDisplay.path}`
      : "";
    if (sourceKey !== detectedSourceRef.current) {
      detectedSourceRef.current = sourceKey;
      void detectAnimation(img);
    }
  };

  const pixelScale =
    imageMetrics && imageMetrics.displayW > 0
      ? (zoom * imageMetrics.displayW) / imageMetrics.naturalW
      : zoom;
  const showPixelGrid = imageMetrics !== null && pixelScale >= GRID_PIXEL_SCALE;

  // 像素网格：以图片真实渲染矩形为基准，用 canvas 按设备像素绘制
  useLayoutEffect(() => {
    if (!showPixelGrid || !imageMetrics) return;
    const canvas = pixelGridCanvasRef.current;
    const stage = lightboxStageRef.current;
    const img = lightboxImgRef.current;
    if (!canvas || !stage || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = () => {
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
      const snap = (v: number) => Math.round(v * dpr) / dpr;

      // 图片与网格共用同一套对齐到设备像素的几何，保证逐像素对齐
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

      const vLines: number[] = [];
      const iStart = Math.max(0, Math.ceil((clipLeft - drawLeft) / cellW));
      const iEnd = Math.floor((clipRight - drawLeft) / cellW);
      for (let i = iStart; i <= iEnd; i++) {
        vLines.push(snap(drawLeft + i * cellW));
      }
      const hLines: number[] = [];
      const jStart = Math.max(0, Math.ceil((clipTop - drawTop) / cellH));
      const jEnd = Math.floor((clipBottom - drawTop) / cellH);
      for (let j = jStart; j <= jEnd; j++) {
        hLines.push(snap(drawTop + j * cellH));
      }

      // 黑 + 白同位置叠加，合成不偏色的灰线，深浅图上均可见
      for (const color of ["rgba(0,0,0,0.35)", "rgba(255,255,255,0.35)"]) {
        ctx.fillStyle = color;
        for (const x of vLines) {
          ctx.fillRect(x, clipTop, line, clipBottom - clipTop);
        }
        for (const y of hLines) {
          ctx.fillRect(clipLeft, y, clipRight - clipLeft, line);
        }
      }
    };

    if (isAnimated && frameMode === "play") {
      // 动图播放模式：逐帧跟随重绘，动画继续播放且网格始终对齐
      let raf = 0;
      const loop = () => {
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
  }, [showPixelGrid, imageMetrics, zoom, offset, frameMode, isAnimated]);

  const resetTransform = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const clearPointerState = () => {
    activePointersRef.current.clear();
    pinchStartDistanceRef.current = null;
  };

  const getPointerMetrics = (pointers: { x: number; y: number }[]) => {
    const [p1, p2] = pointers;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return {
      distance: Math.hypot(dx, dy),
      center: {
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2,
      },
    };
  };

  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
    resetTransform();
    clearPointerState();
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
    resetTransform();
    setDragging(false);
    clearPointerState();
    closeColorFeatures();
    resetAnimation();
    detectedSourceRef.current = null;
  };

  const goPrev = () => {
    setLightboxIndex((prev) => Math.max(prev - 1, 0));
    setExifPanelOpen(false);
    setAIMetadataPanelOpen(false);
    closeColorFeatures();
    resetAnimation();
    resetTransform();
  };

  const goNext = () => {
    setLightboxIndex((prev) => Math.min(prev + 1, images.length - 1));
    setExifPanelOpen(false);
    setAIMetadataPanelOpen(false);
    closeColorFeatures();
    resetAnimation();
    resetTransform();
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (colorPickingRef.current) {
          setColorPicking(false);
          return;
        }
        if (colorPanelOpenRef.current) {
          setColorPanelOpen(false);
          return;
        }
        if (colorAnalysisOpenRef.current) {
          setColorAnalysisOpen(false);
          return;
        }
        closeLightbox();
      }
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    const stage = lightboxStageRef.current;
    if (stage) {
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const currentZoom = zoomRef.current;
        const nextZoom = clampZoom(
          currentZoom * (e.deltaY > 0 ? 1 / 1.15 : 1.15),
          imageMetricsRef.current,
        );
        if (nextZoom === currentZoom) return;
        const rect = stage.getBoundingClientRect();
        const p = {
          x: e.clientX - (rect.left + rect.width / 2),
          y: e.clientY - (rect.top + rect.height / 2),
        };
        const currentOffset = offsetRef.current;
        const ratio = nextZoom / currentZoom;
        setZoom(nextZoom);
        setOffset({
          x: p.x - (p.x - currentOffset.x) * ratio,
          y: p.y - (p.y - currentOffset.y) * ratio,
        });
      };
      const onResize = () => {
        const img = lightboxImgRef.current;
        if (img) {
          setImageMetrics(readImageMetrics(img));
        }
      };
      stage.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("resize", onResize);
      return () => {
        document.removeEventListener("keydown", onKey);
        document.body.style.overflow = "";
        stage.removeEventListener("wheel", onWheel);
        window.removeEventListener("resize", onResize);
      };
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [lightboxOpen, images.length]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!lightboxOpen) {
      setExifPanelOpen(false);
      setAIMetadataPanelOpen(false);
      setExifError("");
      setActiveExif(null);
      setExifLoading(false);
      return;
    }

    setExifError("");
    setExifLoading(false);
    if (!activeImage) {
      setActiveExif(null);
      return;
    }
    if (!supportsExifByOriginalPath(activeImage.original_path)) {
      setActiveExif(null);
      return;
    }
    setActiveExif(exifCache[activeImage.id] ?? null);
  }, [lightboxOpen, lightboxIndex, activeImage, exifCache]);

  return (
    <AdminLayout
      title={t("preview.title")}
      breadcrumbs={
        isFromCollection
          ? [
              { label: t("collections.title"), href: "/collections" },
              {
                label: collectionNameFromSource,
                href:
                  typeof previewSource?.collectionId === "number" &&
                  previewSource.collectionId > 0
                    ? `/collections/${previewSource.collectionId}/works`
                    : "/collections",
              },
              { label: work?.title || t("preview.title") },
            ]
          : [
              { label: t("works.title"), href: "/" },
              { label: work?.title || t("preview.title") },
            ]
      }
      onLogout={publicMode ? undefined : handleLogout}
    >
      {loading ? (
        <div className="text-center text-muted-foreground">
          {t("app.loading")}
        </div>
      ) : !work ? (
        <div className="text-center text-muted-foreground">
          {t("works.workNotFound")}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-4">
            {visibleImages.length > 0 ? (
              visibleImages.map((img, index) => {
                const display = resolveDisplaySource(img);
                return (
                  <div
                    key={img.id}
                    className="bg-card border border-border rounded-lg overflow-hidden"
                  >
                    <div className="relative">
                      <Button
                        variant="ghost"
                        className="w-full h-auto p-0"
                        onClick={() => openLightbox(showAll ? index : 0)}
                      >
                        <AuthImage
                          path={display.path}
                          alt={work?.title ?? ""}
                          variant={display.variant}
                          publicAccess={publicMode}
                          className="w-full max-h-155 object-contain bg-muted"
                        />
                      </Button>
                      {!showAll && images.length > 1 && index === 0 && (
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setShowAll(true)}
                            className="bg-black/60 text-white hover:bg-black/70"
                          >
                            {t("preview.viewAll")}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="bg-card border border-border rounded-lg p-6 text-center text-muted-foreground">
                {t("preview.noImages")}
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg p-6 space-y-5">
            <div>
              <h2 className="text-2xl font-semibold text-foreground">
                {work.title}
              </h2>
              {work.description ? (
                <div className="markdown-body mt-2 text-sm leading-relaxed">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {work.description}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-2">
                  {t("common.noDescription")}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {work.tags?.length ? (
                work.tags.map((tag) => (
                  <Badge key={tag.id} variant="secondary">
                    {tag.name}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">
                  {t("preview.noTags")}
                </span>
              )}
            </div>

            {work.is_public && publicImageLinks.length > 0 && (
              <div className="space-y-2">
                <div className="text-sm text-muted-foreground">
                  {t("preview.publicLinks")}
                </div>
                <div className="flex flex-wrap gap-2">
                  {publicImageLinks.map((link, index) => (
                    <Badge
                      key={`${link}-${index}`}
                      variant="secondary"
                      className="cursor-pointer select-none"
                      onClick={async () => {
                        await writeToClipboard(link);
                        toast.success(
                          t("preview.linkCopied", { index: index + 1 }),
                        );
                      }}
                    >
                      <Link2 className="h-3.5 w-3.5 mr-1" />
                      {t("preview.copyLink")} P{index + 1}
                    </Badge>
                  ))}
                  {publicImageLinks.length > 1 && (
                    <Badge
                      variant="secondary"
                      className="cursor-pointer select-none"
                      onClick={async () => {
                        await writeToClipboard(publicImageLinks.join("\n"));
                        toast.success(
                          t("preview.allLinksCopied", {
                            count: publicImageLinks.length,
                          }),
                        );
                      }}
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" />
                      {t("preview.copyAll")}
                    </Badge>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="text-foreground">
                  {t("works.fields.rating")}
                </span>
                <div className="flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star
                      key={`star-${index}`}
                      className={[
                        "h-4 w-4",
                        index < work.rating
                          ? "fill-primary text-primary"
                          : "text-muted-foreground",
                      ].join(" ")}
                    />
                  ))}
                </div>
                <span className="text-xs">({work.rating}/5)</span>
              </div>
              <div>
                {t("preview.createdAt")}: {formatDateTime(work.created_at)}
              </div>
            </div>

            {publicMode && (
              <div className="pt-2">
                <Button
                  variant="outline"
                  onClick={() => navigate("/public/works")}
                  className="w-full justify-center sm:w-auto"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  {t("preview.returnToPublic")}
                </Button>
              </div>
            )}

            {!publicMode && (
              <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:flex-wrap sm:gap-3">
                <Button
                  variant="outline"
                  onClick={openAddToCollectionDialog}
                  className="w-full justify-center sm:w-auto"
                >
                  <FolderPlus className="h-4 w-4 mr-1" />
                  {t("collections.title").replace("管理", "")}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      disabled={downloading}
                      className="w-full justify-center sm:w-auto"
                    >
                      <Download className="h-4 w-4 mr-1" />
                      {downloading
                        ? t("preview.downloading")
                        : t("preview.download")}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => void handleDownload()}>
                      {t("preview.downloadAll")}
                    </DropdownMenuItem>
                    {images.map((img, index) => (
                      <DropdownMenuItem
                        key={`download-${img.id}`}
                        onClick={() =>
                          void handleDownload(img.id, `P${index + 1}`)
                        }
                      >
                        P{index + 1}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  onClick={() =>
                    navigate(`/works/${work.id}`, {
                      state: previewSource,
                    })
                  }
                  className="w-full justify-center sm:w-auto"
                >
                  <Pencil className="h-4 w-4 mr-1" />
                  {t("common.edit")}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="w-full justify-center sm:w-auto"
                >
                  <Trash2 className="h-4 w-4 mr-1" />
                  {t("common.delete")}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {!publicMode && (
        <Dialog
          open={collectionDialogOpen}
          onOpenChange={(open) => {
            setCollectionDialogOpen(open);
            if (!open) {
              setCollectionError("");
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("preview.addToCollections")}</DialogTitle>
              <DialogDescription>
                {t("preview.addToCollectionsDescription")}
              </DialogDescription>
            </DialogHeader>

            {collectionError && (
              <div className="text-sm text-destructive">{collectionError}</div>
            )}

            <div className="max-h-72 overflow-y-auto rounded-md border border-border">
              {collectionsLoading ? (
                <div className="p-4 text-sm text-muted-foreground">
                  {t("app.loading")}
                </div>
              ) : collections.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">
                  {t("preview.noCollections")}
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {collections.map((collection) => {
                    const selected = selectedCollectionIds.includes(
                      collection.id,
                    );
                    return (
                      <button
                        key={collection.id}
                        type="button"
                        onClick={() => handleToggleCollection(collection.id)}
                        className={[
                          "w-full px-3 py-2 text-left flex items-center justify-between",
                          selected
                            ? "bg-accent text-foreground"
                            : "hover:bg-accent/60 text-foreground",
                        ].join(" ")}
                      >
                        <div>
                          <div className="text-sm font-medium">
                            {collection.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {t("preview.workCount", {
                              count: collection.work_count,
                            })}
                          </div>
                        </div>
                        {selected && <Check className="h-4 w-4 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCollectionDialogOpen(false)}
                disabled={addingToCollection}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleAddToCollection}
                disabled={
                  addingToCollection ||
                  collectionsLoading ||
                  collections.length === 0 ||
                  !hasCollectionSelectionChanged
                }
              >
                {collectionDialogConfirmText}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {!publicMode && (
        <AlertDialog
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            if (!deleting) {
              setDeleteDialogOpen(open);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("preview.confirmDelete")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("preview.confirmDeleteDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>
                {t("common.cancel")}
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? t("common.deleting") : t("common.confirmDelete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {lightboxOpen && activeImage && (
        <div className="fixed inset-0 z-50 bg-black/80">
          <div className="absolute top-4 right-4 z-20 flex gap-2">
            <button
              onClick={() => setColorPicking((prev) => !prev)}
              className={[
                "p-2 text-white rounded-md hover:bg-white/20",
                colorPicking ? "bg-white/30" : "bg-white/10",
              ].join(" ")}
              aria-label={t("lightbox.colorPicker.pick")}
              title={t("lightbox.colorPicker.pickHint")}
            >
              <Pipette className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                if (!activeAIMetadata) {
                  return;
                }
                setAIMetadataPanelOpen((prev) => !prev);
                setExifPanelOpen(false);
                setColorPanelOpen(false);
              }}
              className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label={t("ariaLabels.viewAIMetadata")}
              disabled={!activeAIMetadata}
              title={
                activeAIMetadata
                  ? t("ariaLabels.viewAIMetadata")
                  : t("lightbox.noAIMetadata")
              }
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              onClick={() => void handleOpenExifPanel()}
              className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label={t("ariaLabels.viewExif")}
              disabled={!activeImageSupportsExif}
              title={
                activeImageSupportsExif
                  ? t("ariaLabels.viewExif")
                  : t("lightbox.exifOnlyJpgTiff")
              }
            >
              <FileSearch className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                setColorAnalysisOpen((prev) => !prev);
                setAIMetadataPanelOpen(false);
                setExifPanelOpen(false);
                setColorPanelOpen(false);
                setColorPicking(false);
              }}
              className={[
                "p-2 text-white rounded-md hover:bg-white/20",
                colorAnalysisOpen ? "bg-white/30" : "bg-white/10",
              ].join(" ")}
              aria-label={t("lightbox.colorAnalysis.button")}
              title={t("lightbox.colorAnalysis.button")}
            >
              <Palette className="h-4 w-4" />
            </button>
            {!publicMode && (
              <button
                onClick={() =>
                  void handleDownload(activeImage.id, `P${lightboxIndex + 1}`)
                }
                className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label={t("ariaLabels.downloadOriginal")}
                title={t("ariaLabels.downloadOriginal")}
                disabled={downloading}
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={() =>
                setZoom((z) => clampZoom(z * 1.5, imageMetricsRef.current))
              }
              className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20"
              aria-label={t("lightbox.zoomIn")}
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              onClick={() =>
                setZoom((z) => clampZoom(z / 1.5, imageMetricsRef.current))
              }
              className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20"
              aria-label={t("lightbox.zoomOut")}
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              onClick={resetTransform}
              className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20"
              aria-label={t("lightbox.reset")}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={closeLightbox}
              className="p-2 bg-white/10 text-white rounded-md hover:bg-white/20"
              aria-label={t("common.close")}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {aiMetadataPanelOpen && activeAIMetadata && (
            <div className="absolute top-16 right-4 z-20 w-115 max-w-[calc(100vw-2rem)] rounded-md border border-white/20 bg-black/80 p-3 text-white shadow-lg">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="text-sm font-medium">
                  {t("lightbox.aiMetadata")}
                </div>
                <button
                  onClick={() => setAIMetadataPanelOpen(false)}
                  className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white"
                  aria-label={t("ariaLabels.closeAIMetadataPanel")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="mb-1 text-[11px] uppercase tracking-wide text-white/70">
                    CHECKPOINT
                  </div>
                  <div className="rounded bg-white/10 px-2 py-1 break-all">
                    {activeAIMetadata.checkpoint}
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <div className="text-[11px] uppercase tracking-wide text-white/70">
                      Prompt
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="text-white/80 hover:bg-white/10 hover:text-white"
                      onClick={async () => {
                        await writeToClipboard(activeAIMetadata.prompt);
                        toast.success(t("lightbox.promptCopied"));
                      }}
                      aria-label={t("ariaLabels.copyPrompt")}
                      title={t("ariaLabels.copyPrompt")}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="max-h-28 overflow-y-auto rounded bg-[#132012] px-2 py-1 text-[#c7f7ad] wrap-break-word">
                    {activeAIMetadata.prompt}
                  </div>
                </div>

                {activeAIMetadata.negative_prompt ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <div className="text-[11px] uppercase tracking-wide text-white/70">
                        Negative prompt
                      </div>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-white/80 hover:bg-white/10 hover:text-white"
                        onClick={async () => {
                          await writeToClipboard(
                            activeAIMetadata.negative_prompt || "",
                          );
                          toast.success(t("lightbox.negativePromptCopied"));
                        }}
                        aria-label={t("ariaLabels.copyNegativePrompt")}
                        title={t("ariaLabels.copyNegativePrompt")}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="max-h-28 overflow-y-auto rounded bg-[#2a1919] px-2 py-1 text-[#f4b3b3] wrap-break-word">
                      {activeAIMetadata.negative_prompt}
                    </div>
                  </div>
                ) : null}

                {activeAIMetadata.other_metadata &&
                activeAIMetadata.other_metadata.length > 0 ? (
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wide text-white/70">
                      Other metadata
                    </div>
                    <div className="space-y-1 rounded bg-white/5 p-2">
                      {activeAIMetadata.other_metadata.map((item, index) => (
                        <div
                          key={`${item.key}-${index}`}
                          className="grid grid-cols-[120px_1fr] gap-2"
                        >
                          <div className="text-white/70 break-all">
                            {item.key}
                          </div>
                          <div className="break-all">
                            {(item.values ?? []).join(" ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {exifPanelOpen && (
            <div className="absolute top-16 right-4 z-20 w-90 max-w-[calc(100vw-2rem)] rounded-md border border-white/20 bg-black/80 p-3 text-white shadow-lg">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="text-sm font-medium">{t("lightbox.exif")}</div>
                <button
                  onClick={() => setExifPanelOpen(false)}
                  className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white"
                  aria-label={t("ariaLabels.closeExifPanel")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {exifLoading ? (
                <div className="text-xs text-white/80">{t("app.loading")}</div>
              ) : exifError ? (
                <div className="text-xs text-red-300">{exifError}</div>
              ) : activeExif ? (
                <div className="space-y-2">
                  <div className="text-[11px] text-white/70 break-all">
                    {t("lightbox.file")}: {activeExif.filename}（
                    {activeExif.format.toUpperCase()}）
                  </div>
                  {activeExif.has_exif && activeExif.fields.length > 0 ? (
                    <div className="max-h-[45vh] space-y-1 overflow-y-auto pr-1">
                      {activeExif.fields.map((field) => (
                        <div
                          key={`${field.key}-${field.value}`}
                          className="text-xs"
                        >
                          <span className="text-white/70">{field.key}:</span>
                          <span className="break-all">{field.value}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-white/80">
                      {t("lightbox.noExif")}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-white/80">
                  {t("lightbox.noExif")}
                </div>
              )}
            </div>
          )}

          <button
            onClick={goPrev}
            disabled={lightboxIndex === 0}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 p-2 bg-white/10 text-white rounded-full hover:bg-white/20 disabled:opacity-40"
            aria-label={t("lightbox.prev")}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={goNext}
            disabled={lightboxIndex === images.length - 1}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 p-2 bg-white/10 text-white rounded-full hover:bg-white/20 disabled:opacity-40"
            aria-label={t("lightbox.next")}
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div
            ref={lightboxStageRef}
            className="absolute inset-0 z-10 flex touch-none items-center justify-center"
            style={{ cursor: colorPicking ? "crosshair" : undefined }}
            onDragStart={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              if ((e.target as HTMLElement).tagName === "BUTTON") {
                return;
              }
              if (colorPicking) {
                handlePickColor(e.clientX, e.clientY);
                return;
              }
              activePointersRef.current.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
              });
              e.currentTarget.setPointerCapture(e.pointerId);
              const pointers = Array.from(activePointersRef.current.values());
              if (pointers.length === 1) {
                setDragging(true);
                dragStart.current = {
                  x: e.clientX - offset.x,
                  y: e.clientY - offset.y,
                };
                pinchStartDistanceRef.current = null;
                return;
              }
              if (pointers.length === 2) {
                const { distance, center } = getPointerMetrics(pointers);
                pinchStartDistanceRef.current = distance;
                pinchStartZoomRef.current = zoom;
                pinchStartOffsetRef.current = offset;
                pinchStartCenterRef.current = center;
                setDragging(false);
              }
            }}
            onPointerMove={(e) => {
              if (!activePointersRef.current.has(e.pointerId)) return;
              activePointersRef.current.set(e.pointerId, {
                x: e.clientX,
                y: e.clientY,
              });

              const pointers = Array.from(activePointersRef.current.values());
              if (pointers.length === 2 && pinchStartDistanceRef.current) {
                const { distance, center } = getPointerMetrics(pointers);
                const scale = distance / pinchStartDistanceRef.current;
                const nextZoom = clampZoom(
                  pinchStartZoomRef.current * scale,
                  imageMetricsRef.current,
                );
                setZoom(nextZoom);
                setOffset({
                  x:
                    pinchStartOffsetRef.current.x +
                    (center.x - pinchStartCenterRef.current.x),
                  y:
                    pinchStartOffsetRef.current.y +
                    (center.y - pinchStartCenterRef.current.y),
                });
                return;
              }

              if (!dragging) return;
              pendingOffset.current = {
                x: e.clientX - dragStart.current.x,
                y: e.clientY - dragStart.current.y,
              };
              if (!rafRef.current) {
                rafRef.current = requestAnimationFrame(() => {
                  setOffset(pendingOffset.current);
                  rafRef.current = null;
                });
              }
            }}
            onPointerUp={(e) => {
              activePointersRef.current.delete(e.pointerId);
              const pointers = Array.from(activePointersRef.current.values());
              if (pointers.length === 1) {
                const [point] = pointers;
                setDragging(true);
                dragStart.current = {
                  x: point.x - offset.x,
                  y: point.y - offset.y,
                };
                pinchStartDistanceRef.current = null;
                return;
              }
              setDragging(false);
              pinchStartDistanceRef.current = null;
            }}
            onPointerCancel={(e) => {
              activePointersRef.current.delete(e.pointerId);
              if (activePointersRef.current.size === 0) {
                setDragging(false);
                pinchStartDistanceRef.current = null;
              }
            }}
            onLostPointerCapture={(e) => {
              activePointersRef.current.delete(e.pointerId);
              if (activePointersRef.current.size === 0) {
                setDragging(false);
                pinchStartDistanceRef.current = null;
              }
            }}
          >
            <div
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
              }}
              className="max-h-[90vh] max-w-[90vw] will-change-transform"
            >
              {activeDisplay && (
                <AuthImage
                  path={activeDisplay.path}
                  alt={work?.title ?? ""}
                  variant={activeDisplay.variant}
                  publicAccess={publicMode}
                  src={frameMode === "frame" && frameSrc ? frameSrc : undefined}
                  className="block max-h-[90vh] max-w-[90vw] object-contain pointer-events-none select-none"
                  style={{
                    visibility: showPixelGrid ? "hidden" : undefined,
                  }}
                  onLoad={handleLightboxImageLoad}
                />
              )}
            </div>
            {showPixelGrid && (
              <canvas
                ref={pixelGridCanvasRef}
                className="absolute inset-0 pointer-events-none"
              />
            )}
          </div>
          <div className="absolute bottom-4 left-4 z-20 rounded-md bg-black/60 px-2.5 py-1 text-xs text-white/85 tabular-nums select-none pointer-events-none">
            {Math.round(pixelScale * 100)}%
          </div>
          {isAnimated && (
            <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-md bg-black/60 px-2.5 py-1 text-xs text-white">
              <button
                onClick={() =>
                  setFrameMode((mode) => (mode === "play" ? "frame" : "play"))
                }
                className="rounded p-1 hover:bg-white/20"
                aria-label={
                  frameMode === "play"
                    ? t("lightbox.animation.frameByFrame")
                    : t("lightbox.animation.play")
                }
                title={
                  frameMode === "play"
                    ? t("lightbox.animation.frameByFrame")
                    : t("lightbox.animation.play")
                }
              >
                {frameMode === "play" ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                onClick={() => setFrameIndex((i) => Math.max(0, i - 1))}
                disabled={frameMode === "play" || frameIndex === 0}
                className="rounded p-1 hover:bg-white/20 disabled:opacity-40"
                aria-label={t("lightbox.animation.prevFrame")}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-14 text-center tabular-nums">
                {frameMode === "frame"
                  ? `${frameIndex + 1} / ${frameCount}`
                  : t("lightbox.animation.playing")}
              </span>
              <button
                onClick={() =>
                  setFrameIndex((i) => Math.min(frameCount - 1, i + 1))
                }
                disabled={frameMode === "play" || frameIndex >= frameCount - 1}
                className="rounded p-1 hover:bg-white/20 disabled:opacity-40"
                aria-label={t("lightbox.animation.nextFrame")}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              {frameMode === "frame" && frameDurationMs > 0 && (
                <span className="text-white/60 tabular-nums">
                  {Math.round(frameDurationMs)}ms
                </span>
              )}
            </div>
          )}
          {colorPanelOpen && pickedColor && (
            <ColorPickerPanel
              baseColor={pickedColor}
              pixel={pickedPixel}
              frameLabel={pickerFrameLabel}
              onChange={setPickedColor}
              onClose={() => setColorPanelOpen(false)}
            />
          )}
          {colorAnalysisOpen && (
            <ColorAnalysisPanel
              image={lightboxImgRef.current}
              analysisKey={imageLoadVersion}
              frameLabel={frameModeLabel}
              onClose={() => setColorAnalysisOpen(false)}
            />
          )}
        </div>
      )}
    </AdminLayout>
  );
}
