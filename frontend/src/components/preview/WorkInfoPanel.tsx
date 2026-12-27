import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import {
  Copy,
  Download,
  FolderPlus,
  Link2,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Image } from "@/types/api";
import type { WorkDetail } from "./types";
import {
  formatDateTime,
  normalizePublicImagePath,
  resolveDisplaySource,
  writeToClipboard,
} from "./utils";

interface WorkInfoPanelProps {
  work: WorkDetail;
  images: Image[];
  activeImage?: Image;
  publicMode: boolean;
  downloading: boolean;
  onDownload: (imageId?: number, label?: string) => void;
  onOpenCollections: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onReturnPublic: () => void;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function WorkInfoPanel({
  work,
  images,
  activeImage,
  publicMode,
  downloading,
  onDownload,
  onOpenCollections,
  onEdit,
  onDelete,
  onReturnPublic,
}: WorkInfoPanelProps) {
  const { t } = useTranslation();
  const publicImageLinks = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return images
      .map((image) => {
        const display = resolveDisplaySource(image);
        const normalized = normalizePublicImagePath(
          display.path,
          display.variant,
        );
        if (!normalized) return "";
        return origin ? `${origin}${normalized}` : normalized;
      })
      .filter((link) => link !== "");
  }, [images]);

  return (
    <div className="space-y-5 p-4">
      <div>
        <h1 className="text-xl font-semibold leading-tight text-foreground">
          {work.title}
        </h1>
        {work.description ? (
          <div className="markdown-body mt-3 text-sm leading-relaxed">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {work.description}
            </ReactMarkdown>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            {t("common.noDescription")}
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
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
        <section className="space-y-2 border-t border-border pt-4">
          <div className="text-xs font-medium text-muted-foreground">
            {t("preview.publicLinks")}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {publicImageLinks.map((link, index) => (
              <Button
                key={`${link}-${index}`}
                variant="secondary"
                size="xs"
                onClick={async () => {
                  await writeToClipboard(link);
                  toast.success(t("preview.linkCopied", { index: index + 1 }));
                }}
              >
                <Link2 />
                {t("preview.copyLink")} P{index + 1}
              </Button>
            ))}
            {publicImageLinks.length > 1 && (
              <Button
                variant="secondary"
                size="xs"
                onClick={async () => {
                  await writeToClipboard(publicImageLinks.join("\n"));
                  toast.success(
                    t("preview.allLinksCopied", {
                      count: publicImageLinks.length,
                    }),
                  );
                }}
              >
                <Copy />
                {t("preview.copyAll")}
              </Button>
            )}
          </div>
        </section>
      )}

      {activeImage && (
        <section className="space-y-3 border-t border-border pt-4">
          <h2 className="text-xs font-medium text-muted-foreground">{t("preview.workspace.fileInfo")}</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <div><dt className="text-muted-foreground">{t("preview.workspace.format")}</dt><dd className="mt-1 font-medium">{activeImage.original_path?.split(".").pop()?.toUpperCase() || "-"}</dd></div>
            <div><dt className="text-muted-foreground">{t("preview.workspace.fileSize")}</dt><dd className="mt-1 font-medium">{formatFileSize(activeImage.file_size)}</dd></div>
            <div className="col-span-2"><dt className="text-muted-foreground">{t("preview.workspace.dimensions")}</dt><dd className="mt-1 font-medium tabular-nums">{activeImage.width} × {activeImage.height} px</dd></div>
          </dl>
        </section>
      )}

      <div className="space-y-2 border-t border-border pt-4 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className="text-foreground">{t("works.fields.rating")}</span>
          <div className="flex items-center gap-0.5">
            {Array.from({ length: 5 }).map((_, index) => (
              <Star
                key={index}
                className={
                  index < work.rating
                    ? "h-4 w-4 fill-primary text-primary"
                    : "h-4 w-4 text-muted-foreground"
                }
              />
            ))}
          </div>
          <span className="text-xs">({work.rating}/5)</span>
        </div>
        <div>
          {t("preview.createdAt")}: {formatDateTime(work.created_at)}
        </div>
      </div>

      {publicMode ? (
        <Button
          variant="outline"
          onClick={onReturnPublic}
          className="w-full"
        >
          {t("preview.returnToPublic")}
        </Button>
      ) : (
        <div className="grid grid-cols-2 gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={onOpenCollections}>
            <FolderPlus />
            {t("collections.title")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" disabled={downloading}>
                <Download />
                {downloading ? t("preview.downloading") : t("preview.download")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onClick={() => onDownload()}>
                {t("preview.downloadAll")}
              </DropdownMenuItem>
              {images.map((image, index) => (
                <DropdownMenuItem
                  key={image.id}
                  onClick={() => onDownload(image.id, `P${index + 1}`)}
                >
                  P{index + 1}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button onClick={onEdit}>
            <Pencil />
            {t("common.edit")}
          </Button>
          <Button variant="destructive" onClick={onDelete}>
            <Trash2 />
            {t("common.delete")}
          </Button>
        </div>
      )}
    </div>
  );
}
