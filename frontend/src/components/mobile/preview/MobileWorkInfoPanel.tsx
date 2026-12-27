import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { Copy, Download, Link2, Star } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  formatDateTime,
  normalizePublicImagePath,
  resolveDisplaySource,
  writeToClipboard,
} from "@/components/preview/utils";
import type { WorkDetail } from "@/components/preview/types";
import type { Image } from "@/types/api";

interface MobileWorkInfoPanelProps {
  work: WorkDetail;
  images: Image[];
  activeImage?: Image;
  activeIndex: number;
  publicMode: boolean;
  downloading: boolean;
  onDownload: () => void;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MobileWorkInfoPanel({
  work,
  images,
  activeImage,
  activeIndex,
  publicMode,
  downloading,
  onDownload,
}: MobileWorkInfoPanelProps) {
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

  const copyLink = async (link: string, index: number): Promise<void> => {
    await writeToClipboard(link);
    toast.success(t("preview.linkCopied", { index: index + 1 }));
  };

  return (
    <div className="space-y-5 px-4 pb-6 pt-1">
      <section>
        <h2 className="text-lg font-semibold leading-tight">{work.title}</h2>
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
      </section>

      <section aria-label={t("works.fields.tags")}>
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
      </section>

      <section className="space-y-3 border-t border-border pt-4">
        <div className="flex items-center gap-2 text-sm">
          <span>{t("works.fields.rating")}</span>
          <div
            className="flex items-center gap-0.5"
            aria-label={`${work.rating}/5`}
          >
            {Array.from({ length: 5 }).map((_, index) => (
              <Star
                key={index}
                className={
                  index < work.rating
                    ? "size-4 fill-primary text-primary"
                    : "size-4 text-muted-foreground"
                }
              />
            ))}
          </div>
          <span className="text-xs text-muted-foreground">({work.rating}/5)</span>
        </div>
        <div className="text-xs text-muted-foreground">
          {t("preview.createdAt")}: {formatDateTime(work.created_at)}
        </div>
      </section>

      {activeImage && (
        <section className="space-y-3 border-t border-border pt-4">
          <h3 className="text-xs font-medium text-muted-foreground">
            {t("preview.workspace.fileInfo")} · P{activeIndex + 1}
          </h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <div>
              <dt className="text-muted-foreground">
                {t("preview.workspace.format")}
              </dt>
              <dd className="mt-1 break-all font-medium">
                {activeImage.original_path?.split(".").pop()?.toUpperCase() ||
                  "-"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">
                {t("preview.workspace.fileSize")}
              </dt>
              <dd className="mt-1 font-medium">
                {formatFileSize(activeImage.file_size)}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-muted-foreground">
                {t("preview.workspace.dimensions")}
              </dt>
              <dd className="mt-1 font-medium tabular-nums">
                {activeImage.width} × {activeImage.height} px
              </dd>
            </div>
          </dl>
          {!publicMode && (
            <Button
              variant="outline"
              className="w-full"
              disabled={downloading}
              onClick={onDownload}
            >
              <Download />
              {downloading
                ? t("preview.downloading")
                : t("ariaLabels.downloadOriginal")}
            </Button>
          )}
        </section>
      )}

      {work.is_public && publicImageLinks.length > 0 && (
        <section className="space-y-2 border-t border-border pt-4">
          <h3 className="text-xs font-medium text-muted-foreground">
            {t("preview.publicLinks")}
          </h3>
          <div className="flex flex-wrap gap-2">
            {publicImageLinks.map((link, index) => (
              <Button
                key={`${link}-${index}`}
                variant="secondary"
                size="sm"
                onClick={() => void copyLink(link, index)}
              >
                <Link2 />
                {t("preview.copyLink")} P{index + 1}
              </Button>
            ))}
            {publicImageLinks.length > 1 && (
              <Button
                variant="secondary"
                size="sm"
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
    </div>
  );
}
