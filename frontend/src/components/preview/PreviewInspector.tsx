import { useTranslation } from "react-i18next";
import { Info, Palette, PanelRightClose, Sparkles } from "lucide-react";

import { ColorAnalysisPanel } from "@/components/ColorAnalysisPanel";
import { ColorPickerPanel } from "@/components/ColorPickerPanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Image, ImageExifInfo } from "@/types/api";
import { GenerationPanel, type GenerationView } from "./GenerationPanel";
import type { InspectorTab, WorkDetail } from "./types";
import type { PreviewCanvasController } from "./usePreviewCanvas";
import { WorkInfoPanel } from "./WorkInfoPanel";

interface PreviewInspectorProps {
  work: WorkDetail;
  workId: number;
  images: Image[];
  activeImage?: Image;
  publicMode: boolean;
  activeTab: InspectorTab;
  generationView: GenerationView;
  exifRequest: number;
  exifCache: { current: Map<number, ImageExifInfo> };
  canvas: PreviewCanvasController;
  downloading: boolean;
  onTabChange: (tab: InspectorTab) => void;
  onGenerationViewChange: (view: GenerationView) => void;
  onCollapse: () => void;
  onDownload: (imageId?: number, label?: string) => void;
  onOpenCollections: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onReturnPublic: () => void;
}

const embeddedPanelClass =
  "static z-auto m-4 w-[calc(100%-2rem)] max-w-none max-h-none overflow-visible border-white/10 bg-zinc-950 text-white shadow-none";

export function PreviewInspector({
  work,
  workId,
  images,
  activeImage,
  publicMode,
  activeTab,
  generationView,
  exifRequest,
  exifCache,
  canvas,
  downloading,
  onTabChange,
  onGenerationViewChange,
  onCollapse,
  onDownload,
  onOpenCollections,
  onEdit,
  onDelete,
  onReturnPublic,
}: PreviewInspectorProps) {
  const { t } = useTranslation();
  const tabs = [
    { key: "info" as const, label: t("preview.workspace.info"), icon: Info },
    {
      key: "color" as const,
      label: t("preview.workspace.color"),
      icon: Palette,
    },
    {
      key: "generation" as const,
      label: t("preview.workspace.generation"),
      icon: Sparkles,
    },
  ];

  return (
    <aside className="flex h-full min-h-0 w-full flex-col bg-background">
      <div className="flex h-12 shrink-0 items-center border-b border-border pl-1">
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-0.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onTabChange(tab.key)}
                className={cn(
                  "flex h-9 min-w-0 items-center justify-center gap-1 rounded px-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  activeTab === tab.key && "bg-accent text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="mx-1 size-8 shrink-0"
          onClick={onCollapse}
          aria-label={t("preview.workspace.toggleInspector")}
          title={t("preview.workspace.toggleInspector")}
        >
          <PanelRightClose />
        </Button>
      </div>

      {activeTab === "info" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <WorkInfoPanel
            work={work}
            images={images}
            activeImage={activeImage}
            publicMode={publicMode}
            downloading={downloading}
            onDownload={onDownload}
            onOpenCollections={onOpenCollections}
            onEdit={onEdit}
            onDelete={onDelete}
            onReturnPublic={onReturnPublic}
          />
        </div>
      )}

      {activeTab === "color" && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {canvas.colorPanelOpen && canvas.pickedColor && (
            <ColorPickerPanel
              baseColor={canvas.pickedColor}
              pixel={canvas.pickedPixel}
              frameLabel={canvas.pickerFrameLabel}
              className={embeddedPanelClass}
              onChange={canvas.setPickedColor}
              onClose={() => canvas.setColorPanelOpen(false)}
            />
          )}
          {canvas.colorAnalysisOpen && (
            <ColorAnalysisPanel
              image={canvas.imageRef.current}
              analysisKey={canvas.imageLoadVersion}
              frameLabel={canvas.frameModeLabel}
              className={embeddedPanelClass}
              onClose={() => canvas.setColorAnalysisOpen(false)}
            />
          )}
          {!canvas.colorPanelOpen && !canvas.colorAnalysisOpen && (
            <div className="px-6 py-10 text-center text-sm leading-relaxed text-muted-foreground">
              {t("preview.workspace.colorHint")}
            </div>
          )}
        </div>
      )}

      {activeTab === "generation" && (
        <GenerationPanel
          workId={workId}
          image={activeImage}
          publicMode={publicMode}
          view={generationView}
          exifRequest={exifRequest}
          exifCache={exifCache}
          onViewChange={onGenerationViewChange}
        />
      )}
    </aside>
  );
}
