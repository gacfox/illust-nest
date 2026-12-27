import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Copy, FileSearch, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { workService } from "@/services";
import type { Image, ImageExifInfo } from "@/types/api";
import { supportsExifByOriginalPath, writeToClipboard } from "./utils";

export type GenerationView = "ai" | "exif";

interface GenerationPanelProps {
  workId: number;
  image?: Image;
  publicMode: boolean;
  view: GenerationView;
  exifRequest: number;
  exifCache: { current: Map<number, ImageExifInfo> };
  onViewChange: (view: GenerationView) => void;
}

export function GenerationPanel({
  workId,
  image,
  publicMode,
  view,
  exifRequest,
  exifCache,
  onViewChange,
}: GenerationPanelProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeExif, setActiveExif] = useState<ImageExifInfo | null>(null);
  const metadata = image?.ai_metadata;
  const supportsExif = supportsExifByOriginalPath(image?.original_path);

  useEffect(() => {
    setError("");
    setActiveExif(image ? (exifCache.current.get(image.id) ?? null) : null);
  }, [image?.id]);

  useEffect(() => {
    if (!image || view !== "exif" || exifRequest === 0) return;
    if (!supportsExif) {
      setError(t("preview.exifOnlyJpgTiff"));
      setActiveExif(null);
      return;
    }
    const cached = exifCache.current.get(image.id);
    if (cached) {
      setActiveExif(cached);
      setError("");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");
    const load = async (): Promise<void> => {
      try {
        const response = publicMode
          ? await workService.getPublicImageExif(workId, image.id)
          : await workService.getImageExif(workId, image.id);
        if (cancelled) return;
        if (response.data.code !== 0) {
          setError(response.data.message || t("preview.exifLoadFailed"));
          setActiveExif(null);
          return;
        }
        const info = response.data.data;
        exifCache.current.set(image.id, info);
        setActiveExif(info);
      } catch (loadError) {
        if (cancelled) return;
        console.error(t("preview.exifLoadFailed"), loadError);
        setError(t("preview.exifLoadFailed"));
        setActiveExif(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [workId, image?.id, publicMode, view, exifRequest, supportsExif, t]);

  const copy = async (text: string, message: string): Promise<void> => {
    await writeToClipboard(text);
    toast.success(message);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 grid-cols-2 gap-1 border-b border-border p-2">
        <Button
          variant={view === "ai" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => onViewChange("ai")}
        >
          <Sparkles />
          {t("lightbox.aiMetadata")}
        </Button>
        <Button
          variant={view === "exif" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => onViewChange("exif")}
          disabled={!supportsExif}
          title={
            supportsExif
              ? t("ariaLabels.viewExif")
              : t("lightbox.exifOnlyJpgTiff")
          }
        >
          <FileSearch />
          {t("lightbox.exif")}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {view === "ai" ? (
          metadata ? (
            <div className="space-y-4 text-xs">
              <section>
                <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t("aiMetadata.checkpoint")}
                </div>
                <div className="break-all rounded-md bg-muted px-3 py-2">
                  {metadata.checkpoint}
                </div>
              </section>
              <section>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {t("aiMetadata.prompt")}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      void copy(metadata.prompt, t("lightbox.promptCopied"))
                    }
                    aria-label={t("ariaLabels.copyPrompt")}
                    title={t("ariaLabels.copyPrompt")}
                  >
                    <Copy />
                  </Button>
                </div>
                <div className="whitespace-pre-wrap break-words rounded-md bg-muted px-3 py-2 leading-relaxed">
                  {metadata.prompt}
                </div>
              </section>
              {metadata.negative_prompt && (
                <section>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {t("aiMetadata.negativePrompt")}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() =>
                        void copy(
                          metadata.negative_prompt ?? "",
                          t("lightbox.negativePromptCopied"),
                        )
                      }
                      aria-label={t("ariaLabels.copyNegativePrompt")}
                      title={t("ariaLabels.copyNegativePrompt")}
                    >
                      <Copy />
                    </Button>
                  </div>
                  <div className="whitespace-pre-wrap break-words rounded-md bg-muted px-3 py-2 leading-relaxed">
                    {metadata.negative_prompt}
                  </div>
                </section>
              )}
              {metadata.other_metadata &&
                metadata.other_metadata.length > 0 && (
                  <section>
                    <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      {t("aiMetadata.otherMetadata")}
                    </div>
                    <div className="space-y-2 rounded-md bg-muted p-3">
                      {metadata.other_metadata.map((item, index) => (
                        <div key={`${item.key}-${index}`} className="space-y-1">
                          <div className="break-all font-medium text-muted-foreground">
                            {item.key}
                          </div>
                          <div className="break-all">
                            {(item.values ?? []).join(" ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t("lightbox.noAIMetadata")}
            </div>
          )
        ) : loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            {t("app.loading")}
          </div>
        ) : error ? (
          <div className="py-8 text-center text-sm text-destructive">
            {error}
          </div>
        ) : activeExif ? (
          <div className="space-y-3">
            <div className="break-all text-xs text-muted-foreground">
              {t("lightbox.file")}: {activeExif.filename} ·{" "}
              {activeExif.format.toUpperCase()}
            </div>
            {activeExif.has_exif && activeExif.fields.length > 0 ? (
              <div className="space-y-2">
                {activeExif.fields.map((field) => (
                  <div
                    key={`${field.key}-${field.value}`}
                    className={cn(
                      "grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2",
                      "border-b border-border/60 pb-2 text-xs last:border-0",
                    )}
                  >
                    <span className="break-all text-muted-foreground">
                      {field.key}
                    </span>
                    <span className="break-all">{field.value}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t("lightbox.noExif")}
              </div>
            )}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-muted-foreground">
            {t("lightbox.noExif")}
          </div>
        )}
      </div>
    </div>
  );
}
