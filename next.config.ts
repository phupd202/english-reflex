import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres chạy local bằng WASM) chỉ dùng khi dev, không bundle
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
