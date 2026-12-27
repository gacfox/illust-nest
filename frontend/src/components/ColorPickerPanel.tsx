import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Copy, X } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  buildColorScheme,
  formatHsla,
  formatHsva,
  formatRgba,
  hsvaToCss,
  hsvaToRgba,
  rgbaToHsla,
  toHex,
  type AnalogousOptions,
  type ColorSchemeType,
  type HSVA,
} from "@/lib/color";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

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

const WHEEL_SIZE = 200;
const CENTER = WHEEL_SIZE / 2;
const OUTER_R = 94;
const INNER_R = 74;
const SQUARE_SIDE = Math.round((INNER_R - 10) * Math.SQRT2);
const SQUARE_X = CENTER - SQUARE_SIDE / 2;
const SQUARE_Y = CENTER - SQUARE_SIDE / 2;

function HueWheel({
  base,
  scheme,
  onChange,
}: {
  base: HSVA;
  scheme: HSVA[];
  onChange: (color: HSVA) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragMode = useRef<"hue" | "sv" | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = WHEEL_SIZE * dpr;
    canvas.height = WHEEL_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, WHEEL_SIZE, WHEEL_SIZE);

    // 色相环
    const midR = (OUTER_R + INNER_R) / 2;
    ctx.lineWidth = OUTER_R - INNER_R;
    for (let i = 0; i < 360; i++) {
      const start = ((i - 90 - 0.6) * Math.PI) / 180;
      const end = ((i - 90 + 0.6) * Math.PI) / 180;
      ctx.beginPath();
      ctx.strokeStyle = `hsl(${i}, 100%, 50%)`;
      ctx.arc(CENTER, CENTER, midR, start, end);
      ctx.stroke();
    }

    // S/V 方块：横向 白→纯色，纵向 透明→黑
    ctx.fillStyle = `hsl(${base.h}, 100%, 50%)`;
    ctx.fillRect(SQUARE_X, SQUARE_Y, SQUARE_SIDE, SQUARE_SIDE);
    const whiteGradient = ctx.createLinearGradient(
      SQUARE_X,
      0,
      SQUARE_X + SQUARE_SIDE,
      0,
    );
    whiteGradient.addColorStop(0, "rgba(255,255,255,1)");
    whiteGradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = whiteGradient;
    ctx.fillRect(SQUARE_X, SQUARE_Y, SQUARE_SIDE, SQUARE_SIDE);
    const blackGradient = ctx.createLinearGradient(
      0,
      SQUARE_Y,
      0,
      SQUARE_Y + SQUARE_SIDE,
    );
    blackGradient.addColorStop(0, "rgba(0,0,0,0)");
    blackGradient.addColorStop(1, "rgba(0,0,0,1)");
    ctx.fillStyle = blackGradient;
    ctx.fillRect(SQUARE_X, SQUARE_Y, SQUARE_SIDE, SQUARE_SIDE);

    // 配色标记
    for (const color of scheme) {
      const angle = ((color.h - 90) * Math.PI) / 180;
      const x = CENTER + midR * Math.cos(angle);
      const y = CENTER + midR * Math.sin(angle);
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = hsvaToCss(color);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.stroke();
    }

    // 基色标记（环上）
    const baseAngle = ((base.h - 90) * Math.PI) / 180;
    const bx = CENTER + midR * Math.cos(baseAngle);
    const by = CENTER + midR * Math.sin(baseAngle);
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.stroke();

    // 基色标记（S/V 方块内）
    const sx = SQUARE_X + (base.s / 100) * SQUARE_SIDE;
    const sy = SQUARE_Y + (1 - base.v / 100) * SQUARE_SIDE;
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.stroke();
  }, [base, scheme]);

  const applyPointer = (x: number, y: number) => {
    if (dragMode.current === "hue") {
      const h = (Math.atan2(x - CENTER, CENTER - y) * 180) / Math.PI;
      onChange({ ...base, h: (h + 360) % 360 });
      return;
    }
    if (dragMode.current === "sv") {
      const s = clamp(((x - SQUARE_X) / SQUARE_SIDE) * 100, 0, 100);
      const v = clamp(100 - ((y - SQUARE_Y) / SQUARE_SIDE) * 100, 0, 100);
      onChange({ ...base, s, v });
    }
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
      className="touch-none cursor-crosshair"
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const dist = Math.hypot(x - CENTER, y - CENTER);
        if (dist >= INNER_R && dist <= OUTER_R) {
          dragMode.current = "hue";
        } else if (
          x >= SQUARE_X &&
          x <= SQUARE_X + SQUARE_SIDE &&
          y >= SQUARE_Y &&
          y <= SQUARE_Y + SQUARE_SIDE
        ) {
          dragMode.current = "sv";
        } else {
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        applyPointer(x, y);
      }}
      onPointerMove={(e) => {
        if (!dragMode.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        applyPointer(e.clientX - rect.left, e.clientY - rect.top);
      }}
      onPointerUp={() => {
        dragMode.current = null;
      }}
      onPointerCancel={() => {
        dragMode.current = null;
      }}
    />
  );
}

interface ColorPickerPanelProps {
  baseColor: HSVA;
  pixel: { x: number; y: number } | null;
  frameLabel?: string;
  className?: string;
  onChange: (color: HSVA) => void;
  onClose: () => void;
}

export function ColorPickerPanel({
  baseColor,
  pixel,
  frameLabel,
  className,
  onChange,
  onClose,
}: ColorPickerPanelProps) {
  const { t } = useTranslation();
  const [schemeType, setSchemeType] = useState<ColorSchemeType>("complementary");
  const [analogous, setAnalogous] = useState<AnalogousOptions>({
    count: 5,
    spread: 60,
  });

  const rgba = useMemo(() => hsvaToRgba(baseColor), [baseColor]);
  const hsla = useMemo(() => rgbaToHsla(rgba), [rgba]);
  const scheme = useMemo(
    () => buildColorScheme(baseColor, schemeType, analogous),
    [baseColor, schemeType, analogous],
  );

  const copy = async (text: string) => {
    await copyText(text);
    toast.success(t("lightbox.colorPicker.copied"));
  };

  const infoRows = [
    { label: "HEX", value: toHex(rgba) },
    { label: "RGBA", value: formatRgba(rgba) },
    { label: "HSV", value: formatHsva(baseColor) },
    { label: "HSL", value: formatHsla(hsla) },
  ];

  const schemeTabs: { key: ColorSchemeType; label: string }[] = [
    { key: "complementary", label: t("lightbox.colorPicker.complementary") },
    { key: "triadic", label: t("lightbox.colorPicker.triadic") },
    { key: "tetradic", label: t("lightbox.colorPicker.tetradic") },
    { key: "analogous", label: t("lightbox.colorPicker.analogous") },
  ];

  return (
    <div
      className={cn(
        "absolute top-16 right-4 z-20 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-6rem)] overflow-y-auto rounded-md border border-white/20 bg-black/80 p-3 text-white shadow-lg",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-sm font-medium">
          {t("lightbox.colorPicker.title")}
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-white/80 hover:bg-white/10 hover:text-white"
          aria-label={t("common.close")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div
            className="h-10 w-10 shrink-0 rounded border border-white/30"
            style={{ background: hsvaToCss(baseColor) }}
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-wide">
              {toHex(rgba)}
            </div>
            {pixel && (
              <div className="text-[11px] text-white/60">
                {t("lightbox.colorPicker.pixel")}: ({pixel.x}, {pixel.y})
              </div>
            )}
            {frameLabel && (
              <div className="text-[11px] text-white/60">{frameLabel}</div>
            )}
          </div>
        </div>

        <div className="space-y-1">
          {infoRows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-2 text-xs"
            >
              <span className="w-10 shrink-0 text-white/60">{row.label}</span>
              <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
                {row.value}
              </span>
              <button
                onClick={() => void copy(row.value)}
                className="rounded p-1 text-white/70 hover:bg-white/10 hover:text-white"
                aria-label={row.label}
                title={row.label}
              >
                <Copy className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-center border-t border-white/10 pt-3">
          <HueWheel base={baseColor} scheme={scheme} onChange={onChange} />
        </div>

        <div className="border-t border-white/10 pt-3">
          <div className="mb-2 text-xs font-medium text-white/80">
            {t("lightbox.colorPicker.scheme")}
          </div>
          <div className="mb-2 grid grid-cols-4 gap-1">
            {schemeTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setSchemeType(tab.key)}
                className={[
                  "rounded px-1 py-1 text-[11px]",
                  schemeType === tab.key
                    ? "bg-white/25 text-white"
                    : "bg-white/5 text-white/70 hover:bg-white/15",
                ].join(" ")}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${scheme.length}, minmax(0, 1fr))`,
            }}
          >
            {scheme.map((color, index) => {
              const hex = toHex(hsvaToRgba(color));
              return (
                <button
                  key={`${hex}-${index}`}
                  onClick={() => void copy(hex)}
                  className="group min-w-0"
                  title={hex}
                >
                  <div
                    className="h-10 rounded border border-white/20 group-hover:border-white/60"
                    style={{ background: hsvaToCss(color) }}
                  />
                  <div className="mt-1 truncate text-[9px] text-white/70">
                    {hex}
                  </div>
                </button>
              );
            })}
          </div>

          {schemeType === "analogous" && (
            <div className="mt-3 space-y-2 text-[11px] text-white/70">
              <label className="block">
                {t("lightbox.colorPicker.count")}: {analogous.count}
                <input
                  type="range"
                  min={2}
                  max={8}
                  step={1}
                  value={analogous.count}
                  onChange={(e) =>
                    setAnalogous((prev) => ({
                      ...prev,
                      count: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full accent-white"
                />
              </label>
              <label className="block">
                {t("lightbox.colorPicker.spread")}: {analogous.spread}°
                <input
                  type="range"
                  min={10}
                  max={120}
                  step={5}
                  value={analogous.spread}
                  onChange={(e) =>
                    setAnalogous((prev) => ({
                      ...prev,
                      spread: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full accent-white"
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
