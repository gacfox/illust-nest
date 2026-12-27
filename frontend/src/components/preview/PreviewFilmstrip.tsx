import { useEffect, useRef } from "react";

import { AuthImage } from "@/components/AuthImage";
import { cn } from "@/lib/utils";
import type { Image } from "@/types/api";

interface PreviewFilmstripProps {
  images: Image[];
  activeIndex: number;
  title: string;
  publicMode: boolean;
  onSelect: (index: number) => void;
}

export function PreviewFilmstrip({
  images,
  activeIndex,
  title,
  publicMode,
  onSelect,
}: PreviewFilmstripProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }, [activeIndex]);

  if (images.length === 0) return null;

  return (
    <div className="flex h-[6.5rem] shrink-0 items-center gap-2 overflow-x-auto overflow-y-hidden border-t border-border bg-background px-3 py-2">
      {images.map((image, index) => (
        <button
          key={image.id}
          ref={index === activeIndex ? activeRef : undefined}
          type="button"
          onClick={() => onSelect(index)}
          className={cn(
            "group relative h-20 w-20 shrink-0 overflow-hidden rounded-md border-2 bg-muted transition-colors",
            index === activeIndex
              ? "border-primary ring-1 ring-primary/30"
              : "border-transparent opacity-70 hover:border-border hover:opacity-100",
          )}
          aria-label={`P${index + 1}`}
          aria-current={index === activeIndex ? "true" : undefined}
        >
          <AuthImage
            path={image.thumbnail_path}
            alt={`${title} P${index + 1}`}
            variant="thumbnail"
            publicAccess={publicMode}
            lazy
            className="h-full w-full object-cover"
          />
          <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white">
            P{index + 1}
          </span>
        </button>
      ))}
    </div>
  );
}
