import type { NextConfig } from "next";

const backendOrigin = (
  process.env.CORTEX_BACKEND_URL?.trim() || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  experimental: {
    externalDir: true,
  },
  async rewrites() {
    return [
      {
        source: "/api/cortex/:path*",
        destination: `${backendOrigin}/:path*`,
      },
    ];
  },
};

export default nextConfig;
