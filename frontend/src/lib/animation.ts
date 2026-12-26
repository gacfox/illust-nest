export type AnimatedImageType = "image/gif" | "image/webp" | "image/apng";

export interface ImageDecodeResultLike {
  image: CanvasImageSource & {
    duration?: number;
    displayWidth?: number;
    displayHeight?: number;
    close: () => void;
  };
}

export interface ImageDecoderLike {
  tracks: {
    selectedTrack: { frameCount: number };
    ready: Promise<void>;
  };
  complete: boolean;
  decode(options: { frameIndex: number }): Promise<ImageDecodeResultLike>;
  close(): void;
}

interface ImageDecoderConstructorLike {
  new (init: { data: ArrayBuffer; type: string }): ImageDecoderLike;
  isTypeSupported(type: string): Promise<boolean>;
}

export function getImageDecoderCtor(): ImageDecoderConstructorLike | undefined {
  return (window as unknown as { ImageDecoder?: ImageDecoderConstructorLike })
    .ImageDecoder;
}

function hasBytes(bytes: Uint8Array, offset: number, text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/** 按文件头识别动图格式；静态图或不支持的格式返回 null */
export function sniffAnimatedType(buffer: ArrayBuffer): AnimatedImageType | null {
  const b = new Uint8Array(buffer);
  if (b.length < 32) return null;

  // GIF87a / GIF89a（帧数由解码器进一步确认）
  if (hasBytes(b, 0, "GIF8")) {
    return "image/gif";
  }

  // RIFF .... WEBP，VP8X 动画标志位或 ANIM 块
  if (hasBytes(b, 0, "RIFF") && hasBytes(b, 8, "WEBP")) {
    if (hasBytes(b, 12, "VP8X") && (b[20] & 0x02) !== 0) {
      return "image/webp";
    }
    for (let i = 12; i + 4 <= Math.min(b.length, 4096); i++) {
      if (hasBytes(b, i, "ANIM")) return "image/webp";
    }
    return null;
  }

  // PNG 签名 + acTL 块 → APNG
  if (b[0] === 0x89 && hasBytes(b, 1, "PNG")) {
    for (let i = 8; i + 4 <= Math.min(b.length, 65536); i++) {
      if (hasBytes(b, i, "acTL")) return "image/apng";
    }
    return null;
  }

  return null;
}

/** 创建解码器；浏览器不支持该格式时返回 null */
export async function createAnimationDecoder(
  buffer: ArrayBuffer,
  type: AnimatedImageType,
): Promise<ImageDecoderLike | null> {
  const Ctor = getImageDecoderCtor();
  if (!Ctor) return null;
  try {
    if (!(await Ctor.isTypeSupported(type))) return null;
    const decoder = new Ctor({ data: buffer, type });
    await decoder.tracks.ready;
    return decoder;
  } catch {
    return null;
  }
}

export interface DecodedFrame {
  blobUrl: string;
  durationMs: number;
}

/** 解码指定帧并转成可用于 <img> 的 PNG blob URL */
export async function decodeFrameToBlobUrl(
  decoder: ImageDecoderLike,
  frameIndex: number,
): Promise<DecodedFrame> {
  const result = await decoder.decode({ frameIndex });
  const image = result.image;
  const width = image.displayWidth || 1;
  const height = image.displayHeight || 1;
  const durationMs = (image.duration ?? 0) / 1000;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    image.close();
    throw new Error("canvas context unavailable");
  }
  ctx.drawImage(image, 0, 0);
  image.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("frame toBlob failed");
  return { blobUrl: URL.createObjectURL(blob), durationMs };
}
