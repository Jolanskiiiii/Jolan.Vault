import type { NextConfig } from "next";

const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.replace(/^gs:\/\//, "");

const imageHosts = bucket
  ? [
      {
        protocol: "https" as const,
        hostname: bucket,
        port: "",
        pathname: "/**",
        search: "",
      },
      {
        protocol: "https" as const,
        hostname: "storage.googleapis.com",
        port: "",
        pathname: `/${bucket}/**`,
        search: "",
      },
    ]
  : [];

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  bucket
    ? `img-src 'self' data: blob: https://${bucket} https://storage.googleapis.com`
    : "img-src 'self' data: blob:",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://firebasestorage.googleapis.com",
  "frame-src 'self' https://accounts.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "upgrade-insecure-requests",
].join("; ");

/**
 * `next dev` injects inline HMR bootstrap scripts that this policy would
 * block, so CSP is only sent on a production build. Verified there, not here.
 */
const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Content-Security-Policy", value: contentSecurityPolicy }]
    : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactStrictMode: true,
  typedRoutes: true,
  poweredByHeader: false,
  images: {
    remotePatterns: imageHosts,
    minimumCacheTTL: 60,
    deviceSizes: [360, 480, 640, 828, 1080, 1280, 1920],
    imageSizes: [16, 32, 48, 96, 160, 240, 320, 480, 640],
    formats: ["image/webp"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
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
