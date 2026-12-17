import type { Metadata, Viewport } from "next";
import { Barlow } from "next/font/google";
import { Toaster } from "sonner";
import { ServiceWorkerRegistration } from "@/components/layout/sw-register";
import { Splash, SPLASH_SCRIPT } from "@/components/brand/splash";
import { DARK_MODE_ENABLED, THEME_SCRIPT } from "@/lib/theme";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./timetable.css";

// Písmo 2027: Barlow – technický grotesk v duchu písma loga (Expressway)
const barlow = Barlow({
  variable: "--font-barlow",
  weight: ["400", "500", "600", "700"],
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
        { media: "(prefers-color-scheme: light)", color: "#EEF3F2" },
        { media: "(prefers-color-scheme: dark)", color: "#111213" },
      ]
    : "#EEF3F2",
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
      className={`${barlow.variable} antialiased`}
      data-theme={DARK_MODE_ENABLED ? undefined : "light"}
      suppressHydrationWarning
    >
      <head>
        {DARK_MODE_ENABLED && <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />}
        <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
      </head>
      <body className="min-h-dvh">
        <Splash />
        {children}
        <Toaster
          position="top-center"
          richColors
          closeButton
          toastOptions={{ style: { borderRadius: 14, fontFamily: "var(--font-barlow)" } }}
        />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
