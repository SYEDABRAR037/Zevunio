import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  distDir:
    process.env.ZEVUNIO_NEXT_DIST_DIR === "phase81-validation"
      ? ".next-phase81-validation"
      : ".next",
  experimental: {
    // Supports a validated 5 MB optional event poster plus the text form.
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
