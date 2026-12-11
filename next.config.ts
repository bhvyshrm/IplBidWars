import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['ws', '@neon/config', 'jiti'],
};

export default nextConfig;
