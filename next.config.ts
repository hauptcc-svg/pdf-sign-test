import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Turbopack alias for react-pdf (canvas must be a stub, not false)
  turbopack: {
    resolveAlias: {
      canvas: './canvas-stub.js',
    },
  },
};

export default nextConfig;
