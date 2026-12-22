import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres chạy local bằng WASM) chỉ dùng khi dev, không bundle
  serverExternalPackages: ["@electric-sql/pglite"],
  // Trình duyệt luôn tự xin /favicon.ico → trỏ về icon PNG sinh bởi app/icon.tsx
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon" }];
  },
};

export default nextConfig;
