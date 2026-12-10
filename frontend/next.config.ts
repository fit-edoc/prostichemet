import type { NextConfig } from "next";

const hostedOnVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const configuredBackend = process.env.NEXT_PUBLIC_BACKEND_URL?.trim() || process.env.BACKEND_URL?.trim();
const backendTarget = configuredBackend || (hostedOnVercel ? "" : "http://127.0.0.1:4000");

const nextConfig: NextConfig = {
  async rewrites() {
    let backend: URL;
    try {
      backend = new URL(backendTarget);
    } catch {
      console.warn("Backend API rewrite is unavailable. Set NEXT_PUBLIC_BACKEND_URL to the Render service URL.");
      return [];
    }

    if (backend.hostname === "localhost" && !hostedOnVercel) backend.hostname = "127.0.0.1";
    const loopback = ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(backend.hostname);
    if ((backend.protocol !== "http:" && backend.protocol !== "https:") ||
        (hostedOnVercel && (loopback || backend.protocol !== "https:"))) {
      console.warn("Invalid backend API rewrite target. Vercel needs the public HTTPS backend URL.");
      return [];
    }

    const basePath = backend.pathname.replace(/\/api\/v1\/?$/, "").replace(/\/+$/, "");
    return [{
      source: "/api/v1/:path*",
      destination: `${backend.origin}${basePath}/api/v1/:path*`,
    }];
  },
};

export default nextConfig;
