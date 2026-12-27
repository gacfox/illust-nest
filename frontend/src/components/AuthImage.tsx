import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  CSSProperties,
  ForwardedRef,
  ImgHTMLAttributes,
} from "react";

import { useUploadText } from "@/components/upload/i18n";
import api from "@/services/api";
import { imageService } from "@/services";
import { cn } from "@/lib/utils";

export type AuthImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "src" | "onLoad" | "onError" | "style"
> & {
  path: string;
  alt: string;
  variant?: "thumbnail" | "original" | "transcoded";
  lazy?: boolean;
  publicAccess?: boolean;
  style?: CSSProperties;
  onLoad?: (img: HTMLImageElement) => void;
  onError?: (img: HTMLImageElement) => void;
  /** 直传图片地址（如解码后的帧 blob URL），提供时跳过内部鉴权加载 */
  src?: string;
};

type LoadStatus = "idle" | "loading" | "ready" | "error";
type ImageResult = {
  requestKey: string;
  src: string;
  status: Exclude<LoadStatus, "idle">;
};

function setForwardedRef(
  forwardedRef: ForwardedRef<HTMLImageElement>,
  value: HTMLImageElement | null,
) {
  if (typeof forwardedRef === "function") {
    forwardedRef(value);
  } else if (forwardedRef) {
    forwardedRef.current = value;
  }
}

function getImageUrl(
  path: string,
  variant: "thumbnail" | "original" | "transcoded",
  publicAccess: boolean,
): string {
  if (variant === "original") {
    return publicAccess
      ? imageService.getPublicOriginal(path)
      : imageService.getOriginal(path);
  }
  if (variant === "transcoded") {
    return publicAccess
      ? imageService.getPublicTranscoded(path)
      : imageService.getTranscoded(path);
  }
  return publicAccess
    ? imageService.getPublicThumbnail(path)
    : imageService.getThumbnail(path);
}

export const AuthImage = forwardRef<HTMLImageElement, AuthImageProps>(
  function AuthImage(
    {
      path,
      alt,
      className,
      variant = "thumbnail",
      lazy = false,
      publicAccess = false,
      style,
      onLoad,
      onError,
      src: srcProp,
      ...imageProps
    },
    forwardedRef,
  ) {
    const uploadText = useUploadText();
    const requestKey = `${publicAccess ? "public" : "auth"}:${variant}:${path}`;
    const hasDirectSrc = srcProp !== undefined;
    const [result, setResult] = useState<ImageResult | null>(null);
    const [visibility, setVisibility] = useState<{
      requestKey: string;
      shouldLoad: boolean;
    }>({ requestKey, shouldLoad: !lazy });
    const [failedImageKey, setFailedImageKey] = useState<string | null>(null);
    const placeholderRef = useRef<HTMLDivElement | null>(null);
    const requestSequence = useRef(0);
    const shouldLoad = hasDirectSrc
      ? true
      : visibility.requestKey === requestKey
        ? visibility.shouldLoad
        : !lazy;

    useEffect(() => {
      if (!lazy || hasDirectSrc || shouldLoad) return;
      const element = placeholderRef.current;
      if (!element) {
        setVisibility({ requestKey, shouldLoad: true });
        return;
      }
      if (typeof IntersectionObserver === "undefined") {
        setVisibility({ requestKey, shouldLoad: true });
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setVisibility({ requestKey, shouldLoad: true });
            observer.disconnect();
          }
        },
        { rootMargin: "120px" },
      );
      observer.observe(element);
      return () => observer.disconnect();
    }, [hasDirectSrc, lazy, requestKey, shouldLoad]);

    useEffect(() => {
      if (hasDirectSrc) {
        // Do not reuse a revoked fetched URL if a later render removes src.
        setResult(null);
        return;
      }
      if (!shouldLoad) return;
      const sequence = ++requestSequence.current;
      const controller = new AbortController();
      let objectUrl = "";

      setResult({ requestKey, src: "", status: "loading" });
      const fetchImage = async () => {
        try {
          // The shared axios interceptor attaches the current Bearer token.
          const response = await api.get<Blob>(
            getImageUrl(path, variant, publicAccess),
            { responseType: "blob", signal: controller.signal },
          );
          if (
            controller.signal.aborted ||
            requestSequence.current !== sequence
          ) {
            return;
          }
          objectUrl = URL.createObjectURL(response.data);
          setResult({ requestKey, src: objectUrl, status: "ready" });
        } catch (error) {
          if (
            controller.signal.aborted ||
            requestSequence.current !== sequence
          ) {
            return;
          }
          console.error("加载图片失败", error);
          setResult({ requestKey, src: "", status: "error" });
        }
      };
      void fetchImage();

      return () => {
        controller.abort();
        if (requestSequence.current === sequence) {
          requestSequence.current += 1;
        }
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };
    }, [hasDirectSrc, path, publicAccess, requestKey, shouldLoad, variant]);

    const handleImageRef = useCallback(
      (element: HTMLImageElement | null) => {
        setForwardedRef(forwardedRef, element);
      },
      [forwardedRef],
    );

    const fetchedSrc =
      !hasDirectSrc && result?.requestKey === requestKey ? result.src : "";
    const displaySrc = hasDirectSrc ? srcProp : fetchedSrc;
    const imageKey = hasDirectSrc
      ? `direct:${srcProp}`
      : `fetched:${requestKey}:${fetchedSrc}`;
    const status: LoadStatus = hasDirectSrc
      ? displaySrc
        ? "ready"
        : "error"
      : result?.requestKey === requestKey
        ? result.status
        : shouldLoad
          ? "loading"
          : "idle";
    const showPlaceholder =
      !displaySrc || status !== "ready" || failedImageKey === imageKey;

    if (showPlaceholder) {
      const isError = status === "error" || failedImageKey === imageKey;
      const placeholderText = isError
        ? uploadText("imageLoadError")
        : status === "idle"
          ? uploadText("imagePending")
          : uploadText("imageLoading");
      return (
        <div
          ref={placeholderRef}
          className={cn(
            "flex items-center justify-center bg-muted text-xs text-muted-foreground",
            isError && "text-destructive",
            className,
          )}
          style={style}
          role="img"
          aria-label={`${alt}: ${placeholderText}`}
        >
          {placeholderText}
        </div>
      );
    }

    return (
      <img
        {...imageProps}
        ref={handleImageRef}
        src={displaySrc}
        alt={alt}
        className={className}
        loading={lazy ? "lazy" : imageProps.loading}
        style={style}
        onLoad={(event) => {
          setFailedImageKey(null);
          onLoad?.(event.currentTarget);
        }}
        onError={(event) => {
          setFailedImageKey(imageKey);
          onError?.(event.currentTarget);
        }}
      />
    );
  },
);
