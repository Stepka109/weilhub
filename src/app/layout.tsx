import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import { Toaster } from "sonner";
import { ServiceWorkerRegistration } from "@/components/layout/sw-register";
import { isChristmasSeason } from "@/lib/xmas";
import { DARK_MODE_ENABLED, THEME_SCRIPT } from "@/lib/theme";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./timetable.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "WeilHub",
    template: "%s · WeilHub",
  },
  description: "Neoficiální studentský portál – materiály, úkoly, testy a rozvrh na jednom místě.",
  applicationName: "WeilHub",
  appleWebApp: { capable: true, title: "WeilHub", statusBarStyle: "default" },
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
  icons: { apple: [{ url: "/icons/180", sizes: "180x180", type: "image/png" }] },
};

export const viewport: Viewport = {
  themeColor: DARK_MODE_ENABLED
    ? [
        { media: "(prefers-color-scheme: light)", color: "#1B3A6B" },
        { media: "(prefers-color-scheme: dark)", color: "#0D1626" },
      ]
    : isChristmasSeason()
      ? "#14532d"
      : "#1B3A6B",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme nastavuje skript níže ještě před hydratací (uložená volba vzhledu);
    // s vypnutým tmavým vzhledem je stránka napevno světlá
    <html
      lang="cs"
      className={`${inter.variable} ${manrope.variable} antialiased${isChristmasSeason() ? " xmas" : ""}`}
      data-theme={DARK_MODE_ENABLED ? undefined : "light"}
      suppressHydrationWarning
    >
      <head>{DARK_MODE_ENABLED && <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />}</head>
      <body className="min-h-dvh">
        {children}
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{ style: { borderRadius: 18, fontFamily: "var(--font-inter)" } }}
        />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
