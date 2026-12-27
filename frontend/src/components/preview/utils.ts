import type { Image } from "@/types/api";
import type { DisplaySource, DisplayVariant } from "./types";

export function formatDateTime(value?: string): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function normalizePublicImagePath(
  path: string,
  kind: DisplayVariant,
): string {
  if (!path) return "";
  let cleaned = path.startsWith("/") ? path.slice(1) : path;
  const prefixMap: Record<DisplayVariant, string> = {
    thumbnail: "uploads/thumbnails/",
    original: "uploads/originals/",
    transcoded: "uploads/transcoded/",
  };
  const prefix = prefixMap[kind];
  if (cleaned.startsWith(prefix)) {
    cleaned = cleaned.slice(prefix.length);
  }
  const apiPrefixMap: Record<DisplayVariant, string> = {
    thumbnail: "/api/public/images/thumbnails",
    original: "/api/public/images/originals",
    transcoded: "/api/public/images/transcoded",
  };
  return `${apiPrefixMap[kind]}/${cleaned}`;
}

export function resolveDisplaySource(img: Image): DisplaySource {
  if (img.transcoded_path) {
    return { path: img.transcoded_path, variant: "transcoded" };
  }
  if (img.original_path) {
    return { path: img.original_path, variant: "original" };
  }
  return { path: img.thumbnail_path, variant: "thumbnail" };
}

export function supportsExifByOriginalPath(path?: string): boolean {
  if (!path) return false;
  const cleaned = path.toLowerCase();
  return (
    cleaned.endsWith(".jpg") ||
    cleaned.endsWith(".jpeg") ||
    cleaned.endsWith(".tif") ||
    cleaned.endsWith(".tiff")
  );
}

export async function writeToClipboard(text: string): Promise<void> {
  if (!text) return;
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
}

export function parseDownloadFilename(contentDisposition?: string): string {
  if (!contentDisposition) return "";
  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1]).replace(/"/g, "");
  }
  const plainMatch = contentDisposition.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1] ?? "";
}

export function saveBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || "download.bin";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
