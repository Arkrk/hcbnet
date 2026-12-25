import type { NextConfig } from 'next';

/**
 * 環境変数 `R2_PUBLIC_URL` からリモート画像許可パターンを生成する。
 * 未設定時やカスタムホスト利用時も含め、HTTPS 画像の最適化を安全に許可する。
 *
 * @returns `next/image` 用の `remotePatterns` 配列
 */
function buildImageRemotePatterns(): NonNullable<
  NextConfig['images']
>['remotePatterns'] {
  const patterns: NonNullable<NextConfig['images']>['remotePatterns'] = [
    { protocol: 'https', hostname: '**' },
  ];

  const r2Url = process.env.R2_PUBLIC_URL?.trim();
  if (r2Url) {
    try {
      const parsed = new URL(r2Url);
      if (parsed.protocol === 'http:') {
        patterns.push({
          protocol: 'http',
          hostname: parsed.hostname,
          port: parsed.port || undefined,
        });
      }
    } catch {
      // 無効な URL 形式の場合は既定パターンのみ使用
    }
  }

  return patterns;
}

const nextConfig: NextConfig = {
  transpilePackages: ['@hcbnet/markdown', '@hcbnet/types'],
  images: {
    formats: ['image/avif', 'image/webp'],
    imageSizes: [160, 256, 384],
    deviceSizes: [640, 828, 1200],
    minimumCacheTTL: 2678400,
    remotePatterns: buildImageRemotePatterns(),
  },
};

export default nextConfig;
