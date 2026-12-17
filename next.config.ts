import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Aplikace je téměř celá personalizovaná (přihlášený uživatel), proto
  // používáme klasický dynamický rendering bez Cache Components.
  poweredByHeader: false,
  experimental: {
    // Poznámky s kresbami perem mohou mít víc než výchozí 1 MB (Vercel dovolí max. 4,5 MB)
    serverActions: {
      bodySizeLimit: "4mb",
      // Testovací verze běží i přes weilhub.cz (přesměrování z ostrého webu)
      allowedOrigins: ["weilhub.cz", "www.weilhub.cz"],
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Service worker nesmí být dlouhodobě cachován prohlížečem
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
