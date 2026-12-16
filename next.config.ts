import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Supports a validated 5 MB optional event poster plus the text form.
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
