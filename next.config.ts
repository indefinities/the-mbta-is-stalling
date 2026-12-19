import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Preview deployments on Vercel show the Vercel Toolbar (comments, feedback), which loads from
// vercel.live: allow it there only. Vercel sets VERCEL_ENV during its builds.
const isPreview = process.env.VERCEL_ENV === "preview";
const toolbar = (...sources: string[]) => (isPreview ? sources : []);

// Every page is prerendered at build time, so the policy can't use per-request nonces. Next.js
// inlines the page data in <script> tags, which needs 'unsafe-inline'; React needs 'unsafe-eval'
// only in development. Fonts are self-hosted by next/font, and the browser makes no requests to
// other sites (the MBTA data is fetched during the build).
const csp = {
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : []), ...toolbar("https://vercel.live")],
  "style-src": ["'self'", "'unsafe-inline'", ...toolbar("https://vercel.live")],
  "img-src": ["'self'", "blob:", "data:", ...toolbar("https://vercel.live", "https://vercel.com")],
  "font-src": ["'self'", ...toolbar("https://vercel.live", "https://assets.vercel.com")],
  "connect-src": ["'self'", ...toolbar("https://vercel.live", "wss://ws-us3.pusher.com")],
  "frame-src": isPreview ? ["https://vercel.live"] : ["'none'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
  // Not in development: it would send localhost's requests over HTTPS.
  ...(isDev ? {} : { "upgrade-insecure-requests": [] }),
};

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: Object.entries(csp)
      .map(([directive, sources]) => [directive, ...sources].join(" "))
      .join("; "),
  },
  // Vercel already sends Strict-Transport-Security on its domains and on custom domains.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // For browsers that don't support CSP's frame-ancestors.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
