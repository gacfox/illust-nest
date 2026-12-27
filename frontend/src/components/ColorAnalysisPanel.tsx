import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Copy, X } from "lucide-react";

import { analyzeImage, type ColorAnalysis } from "@/lib/colorAnalysis";
import { toHex } from "@/lib/color";
import { cn } from "@/lib/utils";

async function copyText(text: string) {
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

const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;

function Histogram({
  values,
  colorOf,
}: {
  values: number[];
  colorOf: (index: number) => string;
}) {
  const max = Math.max(...values, 1e-6);
  return (
    <div className="flex h-12 items-end gap-px">
      {values.map((value, index) => (
        <div
          key={index}
          className="flex-1 rounded-t-[1px]"
          style={{
            height: `${Math.max((value / max) * 100, value > 0 ? 4 : 0)}%`,
            background: colorOf(index),
          }}
        />
      ))}
    </div>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <div className="mb-2 text-xs font-medium text-white/80">{children}</div>;
}

const DONUT_R = 40;
const DONUT_C = 2 * Math.PI * DONUT_R;

function PaletteDonut({
  analysis,
  onCopy,
}: {
  analysis: ColorAnalysis;
  onCopy: (text: string) => void;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const active = analysis.palette[activeIndex ?? 0];

  let offset = 0;
  const segments = analysis.palette.map((color, index) => {
    const length = Math.max(color.ratio * DONUT_C - 1.5, 0.5);
    const segment = { color, index, length, offset };
    offset += color.ratio * DONUT_C;
    return segment;
  });

  return (
    <div className="flex items-center gap-3">
      <div className="relative h-28 w-28 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          {segments.map(({ color, index, length, offset: dashOffset }) => (
            <circle
              key={index}
              cx="50"
              cy="50"
              r={DONUT_R}
              fill="none"
              stroke={`rgb(${color.rgba.r}, ${color.rgba.g}, ${color.rgba.b})`}
              strokeWidth={activeIndex === index ? 20 : 15}
              strokeDasharray={`${length} ${DONUT_C - length}`}
              strokeDashoffset={-dashOffset}
              className="cursor-pointer transition-[stroke-width]"
              onPointerEnter={() => setActiveIndex(index)}
              onPointerLeave={() => setActiveIndex(null)}
              onClick={() => onCopy(toHex(color.rgba))}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-[10px] text-white/90">
            {toHex(active.rgba)}
          </span>
          <span className="text-sm font-semibold tabular-nums">
            {percent(active.ratio)}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-0.5">
        {analysis.palette.map((color, index) => {
          const hex = toHex(color.rgba);
          return (
            <button
              key={`${hex}-${index}`}
              onClick={() => onCopy(hex)}
              onPointerEnter={() => setActiveIndex(index)}
              onPointerLeave={() => setActiveIndex(null)}
              className={[
                "flex w-full items-center gap-1.5 rounded px-1 py-px text-left",
                activeIndex === index ? "bg-white/15" : "hover:bg-white/10",
              ].join(" ")}
              title={hex}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  background: `rgb(${color.rgba.r}, ${color.rgba.g}, ${color.rgba.b})`,
                }}
              />
              <span className="flex-1 truncate font-mono text-[10px] text-white/80">
                {hex}
              </span>
              <span className="text-[10px] text-white/60 tabular-nums">
                {percent(color.ratio)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ColorAnalysisPanel({
  image,
  analysisKey,
  frameLabel,
  className,
  onClose,
}: {
  image: HTMLImageElement | null;
  /** 图片加载版本号：换帧/换图后强制重新分析（同一 <img> 元素会被复用） */
  analysisKey?: number;
  frameLabel?: string;
  className?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const analysis: ColorAnalysis | null = useMemo(
    () => (image ? analyzeImage(image) : null),
    [image, analysisKey],
  );

  const copy = async (text: string) => {
    await copyText(text);
    toast.success(t("lightbox.colorAnalysis.copied"));
  };

  const toneLabel = (tone: { h: number; s: number } | null) =>
    tone ? `H ${tone.h}° S ${tone.s}%` : "-";

  const temperatureKey = analysis
    ? analysis.warmRatio + analysis.coolRatio < 0.05
      ? "temperatureAchromatic"
      : analysis.coolRatio > analysis.warmRatio * 1.5
        ? "temperatureCool"
        : analysis.warmRatio > analysis.coolRatio * 1.5
          ? "temperatureWarm"
          : "temperatureNeutral"
    : "temperatureNeutral";

  return (
    <div
      className={cn(
        "absolute top-16 right-4 z-20 w-85 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-6rem)] overflow-y-auto rounded-md border border-white/20 bg-black/80 p-3 text-white shadow-lg",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-sm font-medium">
          {t("lightbox.colorAnalysis.title")}
        </div>
        {frameLabel && (
          <div className="mr-auto text-[11px] text-white/60">{frameLabel}</div>
        )}
        <button
          onClick={onClose}
          className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white"
          aria-label={t("common.close")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!analysis || analysis.palette.length === 0 ? (
        <div className="py-6 text-center text-xs text-white/60">
          {t("lightbox.colorAnalysis.noData")}
        </div>
      ) : (
        <div className="space-y-4">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <SectionTitle>{t("lightbox.colorAnalysis.palette")}</SectionTitle>
              <button
                onClick={() =>
                  void copy(
                    analysis.palette.map((c) => toHex(c.rgba)).join("\n"),
                  )
                }
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-white/70 hover:bg-white/10 hover:text-white"
              >
                <Copy className="h-3 w-3" />
                {t("lightbox.colorAnalysis.copyAll")}
              </button>
            </div>
            <PaletteDonut analysis={analysis} onCopy={(text) => void copy(text)} />
          </section>

          <section className="border-t border-white/10 pt-3">
            <SectionTitle>
              {t("lightbox.colorAnalysis.hueDistribution")}
            </SectionTitle>
            <Histogram
              values={analysis.hueHistogram}
              colorOf={(index) => `hsl(${index * 10 + 5}, 70%, 50%)`}
            />
            <div className="mt-2 space-y-1 text-[11px] text-white/70">
              <div>
                {t("lightbox.colorAnalysis.dominantHue")}:{" "}
                {analysis.dominantHueBin !== null
                  ? `${analysis.dominantHueBin * 10}°–${analysis.dominantHueBin * 10 + 10}°`
                  : "-"}
              </div>
              <div className="flex items-center gap-2">
                {t("lightbox.colorAnalysis.achromatic")}:{" "}
                {percent(analysis.achromaticRatio)}
                <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
                  <div
                    className="h-full bg-white/50"
                    style={{ width: percent(analysis.achromaticRatio) }}
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="border-t border-white/10 pt-3">
            <SectionTitle>
              {t("lightbox.colorAnalysis.valueSaturation")}
            </SectionTitle>
            <Histogram
              values={analysis.valueHistogram}
              colorOf={(index) => {
                const v = Math.round(((index + 0.5) / 10) * 255);
                return `rgb(${v}, ${v}, ${v})`;
              }}
            />
            <div className="mt-2 space-y-1 text-[11px] text-white/70">
              <div>
                {t("lightbox.colorAnalysis.shadows")}{" "}
                {percent(analysis.shadowRatio)} /{" "}
                {t("lightbox.colorAnalysis.midtones")}{" "}
                {percent(analysis.midRatio)} /{" "}
                {t("lightbox.colorAnalysis.highlights")}{" "}
                {percent(analysis.highlightRatio)}
              </div>
              <div>
                {t("lightbox.colorAnalysis.avgSaturation")}:{" "}
                {Math.round(analysis.averageSaturation)}%
              </div>
            </div>
          </section>

          <section className="border-t border-white/10 pt-3">
            <SectionTitle>
              {t("lightbox.colorAnalysis.toneReference")}
            </SectionTitle>
            <div className="space-y-1 text-xs">
              {(
                [
                  [
                    t("lightbox.colorAnalysis.shadowTone"),
                    analysis.shadowTone,
                  ],
                  [
                    t("lightbox.colorAnalysis.highlightTone"),
                    analysis.highlightTone,
                  ],
                ] as const
              ).map(([label, tone]) => (
                <div key={label} className="flex items-center gap-2">
                  <span
                    className="h-4 w-4 shrink-0 rounded border border-white/20"
                    style={{
                      background: tone
                        ? `rgb(${tone.rgba.r}, ${tone.rgba.g}, ${tone.rgba.b})`
                        : "transparent",
                    }}
                  />
                  <span className="w-10 shrink-0 text-white/60">{label}</span>
                  <span className="flex-1 font-mono text-[11px]">
                    {toneLabel(tone)}
                  </span>
                  {tone && (
                    <button
                      onClick={() => void copy(toneLabel(tone))}
                      className="rounded p-1 text-white/70 hover:bg-white/10 hover:text-white"
                      aria-label={label}
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
              <div className="pt-1 text-[11px] text-white/70">
                {t("lightbox.colorAnalysis.temperature")}:{" "}
                {t(`lightbox.colorAnalysis.${temperatureKey}`)}
                {analysis.warmRatio + analysis.coolRatio >= 0.05 && (
                  <span className="text-white/50">
                    {" "}
                    ({t("lightbox.colorAnalysis.warm")}{" "}
                    {percent(analysis.warmRatio)} /{" "}
                    {t("lightbox.colorAnalysis.cool")}{" "}
                    {percent(analysis.coolRatio)})
                  </span>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
