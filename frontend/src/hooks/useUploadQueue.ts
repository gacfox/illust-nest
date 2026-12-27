import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AIImageMetadata } from "@/types/api";

export type UploadHashStatus = "hashing" | "ready" | "error";

export type UploadItem = {
  id: string;
  file: File;
  previewUrl: string;
  imageHash: string;
  hashStatus: UploadHashStatus;
  requiresTranscode: boolean;
  aiMetadata?: AIImageMetadata;
};

let uploadSequence = 0;

function nextUploadId(): string {
  uploadSequence += 1;
  return `upload-${Date.now()}-${uploadSequence}`;
}

async function computeImageHash(file: File): Promise<string> {
  if (!window.crypto?.subtle) {
    throw new Error("Web Crypto API is not available");
  }
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function useUploadQueue() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const itemsRef = useRef<UploadItem[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      itemsRef.current = [];
    };
  }, []);

  const updateItem = useCallback(
    (id: string, update: (item: UploadItem) => UploadItem) => {
      setItems((previous) => {
        const next = previous.map((item) =>
          item.id === id ? update(item) : item,
        );
        itemsRef.current = next;
        return next;
      });
    },
    [],
  );

  const calculateHash = useCallback(
    async (id: string, file: File) => {
      updateItem(id, (item) => ({
        ...item,
        imageHash: "",
        hashStatus: "hashing",
      }));
      try {
        const imageHash = await computeImageHash(file);
        if (!mountedRef.current) return;
        updateItem(id, (item) => ({
          ...item,
          imageHash,
          hashStatus: "ready",
        }));
      } catch {
        if (!mountedRef.current) return;
        updateItem(id, (item) => ({
          ...item,
          imageHash: "",
          hashStatus: "error",
        }));
      }
    },
    [updateItem],
  );

  const addFiles = useCallback(
    (files: FileList | File[] | null): number => {
      if (!files || files.length === 0) return 0;

      const accepted: UploadItem[] = [];
      let rejectedCount = 0;
      Array.from(files).forEach((file) => {
        if (!isSupportedUploadFile(file)) {
          rejectedCount += 1;
          return;
        }
        accepted.push({
          id: nextUploadId(),
          file,
          previewUrl: URL.createObjectURL(file),
          imageHash: "",
          hashStatus: "hashing",
          requiresTranscode: shouldShowTranscodePlaceholder(file),
        });
      });

      if (accepted.length > 0) {
        setItems((previous) => {
          const next = [...previous, ...accepted];
          itemsRef.current = next;
          return next;
        });
        accepted.forEach((item) => void calculateHash(item.id, item.file));
      }
      return rejectedCount;
    },
    [calculateHash],
  );

  const remove = useCallback((id: string) => {
    const target = itemsRef.current.find((item) => item.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems((previous) => {
      const next = previous.filter((item) => item.id !== id);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const move = useCallback((id: string, direction: -1 | 1) => {
    setItems((previous) => {
      const from = previous.findIndex((item) => item.id === id);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= previous.length) return previous;
      const next = [...previous];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const setMetadata = useCallback(
    (id: string, metadata: AIImageMetadata | null) => {
      updateItem(id, (item) => ({
        ...item,
        aiMetadata: metadata ?? undefined,
      }));
    },
    [updateItem],
  );

  const retryHash = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((item) => item.id === id);
      if (target) void calculateHash(id, target.file);
    },
    [calculateHash],
  );

  const clear = useCallback(() => {
    itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    itemsRef.current = [];
    setItems([]);
  }, []);

  const hashingCount = useMemo(
    () => items.filter((item) => item.hashStatus === "hashing").length,
    [items],
  );
  const hasHashErrors = useMemo(
    () => items.some((item) => item.hashStatus === "error"),
    [items],
  );
  const ready =
    items.length > 0 &&
    hashingCount === 0 &&
    items.every((item) => item.hashStatus === "ready" && item.imageHash);

  return {
    items,
    hashingCount,
    hasHashErrors,
    ready,
    addFiles,
    remove,
    move,
    setMetadata,
    retryHash,
    clear,
  };
}

export function shouldShowTranscodePlaceholder(file: File): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = file.type.toLowerCase();
  return (
    mime === "image/tiff" ||
    mime === "image/bmp" ||
    mime === "image/x-ms-bmp" ||
    mime === "image/psd" ||
    mime === "image/x-psd" ||
    mime === "image/photoshop" ||
    mime === "image/x-photoshop" ||
    applicationImageMimeTypes.has(mime) ||
    mime === "image/heic" ||
    mime === "image/heif" ||
    mime === "image/avif" ||
    transcodeExtensions.has(ext)
  );
}

const applicationImageMimeTypes = new Set([
  "application/photoshop",
  "application/x-photoshop",
  "application/psd",
  "application/postscript",
  "application/illustrator",
]);

const transcodeExtensions = new Set([
  "tif",
  "tiff",
  "bmp",
  "dib",
  "psd",
  "ai",
  "heic",
  "heif",
  "avif",
]);

const supportedUploadMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/apng",
  "image/gif",
  "image/webp",
  "image/bmp",
  "image/x-ms-bmp",
  "image/tiff",
  "image/psd",
  "image/x-psd",
  "image/photoshop",
  "image/x-photoshop",
  ...applicationImageMimeTypes,
  "image/heic",
  "image/heif",
  "image/avif",
]);

const supportedUploadExtensions = new Set([
  "jpg",
  "jpeg",
  "png",
  "apng",
  "gif",
  "webp",
  "bmp",
  "dib",
  "tif",
  "tiff",
  "psd",
  "ai",
  "heic",
  "heif",
  "avif",
]);

function isSupportedUploadFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  if (supportedUploadMimeTypes.has(mime)) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return supportedUploadExtensions.has(ext);
}
