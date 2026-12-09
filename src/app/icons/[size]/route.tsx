import { ImageResponse } from "next/og";
import { BOOK } from "@/components/brand/logo";

/** PNG ikony pro PWA a iOS generované ze stejného SVG symbolu jako logo. */
const SIZES: Record<string, { size: number; maskable: boolean }> = {
  "192": { size: 192, maskable: false },
  "512": { size: 512, maskable: false },
  "180": { size: 180, maskable: false },
  maskable: { size: 512, maskable: true },
};

export function generateStaticParams() {
  return Object.keys(SIZES).map((size) => ({ size }));
}

export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size: key } = await ctx.params;
  const cfg = SIZES[key];
  if (!cfg) return new Response("Not found", { status: 404 });
  const { size, maskable } = cfg;
  // Maskovatelná ikona potřebuje bezpečnou zónu (~80 %) a plné pozadí
  const inner = maskable ? size * 0.62 : size;

  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: maskable ? "#EBF2F2" : "transparent",
        }}
      >
        <svg width={inner} height={inner} viewBox={maskable ? "4 -3 92 106" : "-22 -24 144 148"}>
          {!maskable && <rect x="-22" y="-24" width="144" height="148" rx="34" fill="#EBF2F2" />}
          <defs>
            <linearGradient id="g" gradientTransform="rotate(25)" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#050922" />
              <stop offset="100%" stopColor="#6EE6C7" />
            </linearGradient>
          </defs>
          <path d={BOOK} fill="url(#g)" />
        </svg>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=604800, immutable" } },
  );
}
