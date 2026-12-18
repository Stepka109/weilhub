import { ImageResponse } from "next/og";
import { ICON_COLORS, WORD_W } from "@/components/brand/logo";

/**
 * PNG ikony pro plochu telefonu (PWA, iOS): písmeno W na tmavém pozadí
 * (varianta A). iOS si rohy zaobluje sám, proto plné pozadí bez rohů;
 * maskovatelná ikona má W menší, aby se vešlo do bezpečné zóny.
 */
const SIZES: Record<string, { size: number; rounded: boolean; scale: number }> = {
  "192": { size: 192, rounded: true, scale: 1 },
  "512": { size: 512, rounded: true, scale: 1 },
  "180": { size: 180, rounded: false, scale: 1 },
  maskable: { size: 512, rounded: false, scale: 0.8 },
};

export function generateStaticParams() {
  return Object.keys(SIZES).map((size) => ({ size }));
}

export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size: key } = await ctx.params;
  const cfg = SIZES[key];
  if (!cfg) return new Response("Not found", { status: 404 });
  const { size, rounded, scale } = cfg;
  const { bg, fg } = ICON_COLORS.dark;
  // W (128 × 100) zabírá 52 % šířky ikony, u maskovatelné méně
  const w = size * 0.52 * scale;

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: bg,
          borderRadius: rounded ? size * 0.225 : 0,
        }}
      >
        <svg width={w} height={(w * 100) / 128} viewBox="0 0 128 100">
          {WORD_W.map((d) => (
            <path key={d} d={d} fill={fg} />
          ))}
        </svg>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=604800, immutable" } },
  );
}
