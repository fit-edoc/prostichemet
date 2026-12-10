import type { NextConfig } from "next";

const rawBackendUrl =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://127.0.0.1:4000";

const backendUrl = rawBackendUrl.replace(/^(https?:\/\/)localhost(?=[:/]|$)/i, (_, protocol: string) => `${protocol}127.0.0.1`).replace(/\/api\/v1\/?$/, "").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  /* config options here */
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl.replace(/\/+$/, "")}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
