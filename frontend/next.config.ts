import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  const api = (process.env.CORTEX_BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
  return {
    images: { unoptimized: true },
    devIndicators: false,
    ...(development ? {
      async rewrites() {
        return [{ source: "/api/cortex/:path*", destination: `${api}/:path*` }];
      },
    } : { output: "export" }),
  };
}
