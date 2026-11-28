import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@hcbnet/markdown', '@hcbnet/types'],
};

export default nextConfig;
