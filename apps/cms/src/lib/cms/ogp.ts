import type { OgpData } from '@hcbnet/types';

const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '0.0.0.0',
  '::1',
  '[::1]',
  'metadata.google.internal',
]);

/**
 * SSRF を防止するため、外部公開用の安全な HTTP(S) URL であるかを検証する。
 *
 * @param rawUrl 検証対象の URL 文字列
 * @returns 正規化された `URL` オブジェクト。安全でない場合は `null`
 */
export function parseSafePublicUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('[fd') ||
    host.startsWith('[fe80:') ||
    PRIVATE_IPV4_PATTERNS.some((pattern) => pattern.test(host))
  ) {
    return null;
  }

  return parsed;
}

/**
 * HTML 実体参照をプレーンテキストへ簡易デコードする。
 *
 * @param value デコード対象の文字列
 * @returns デコード後の文字列
 */
function decodeHtmlEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'")
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .trim();
}

/**
 * HTML 文字列から指定された meta タグの content 値を抽出する。
 *
 * @param html 対象の HTML 文字列
 * @param propertyOrName `property` または `name` 属性値
 * @returns 抽出されたコンテンツ文字列または `undefined`
 */
function extractMetaContent(html: string, propertyOrName: string): string | undefined {
  const escaped = propertyOrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
      'i',
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
      'i',
    ),
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1]);
    }
  }
  return undefined;
}

/**
 * HTML 文字列から `<title>` タグのテキストを抽出する。
 *
 * @param html 対象の HTML 文字列
 * @returns タイトル文字列または `undefined`
 */
function extractTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) {
    return undefined;
  }
  return decodeHtmlEntities(match[1].replace(/\s+/g, ' '));
}

/**
 * HTML 文字列からファビコン URL を抽出し絶対 URL に解決する。
 *
 * @param html 対象の HTML 文字列
 * @param baseUrl 基準となる URL
 * @returns ファビコンの完全 URL
 */
function extractFavicon(html: string, baseUrl: URL): string {
  const iconPattern =
    /<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["'][^>]*>|<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*icon[^"']*["'][^>]*>/i;
  const match = html.match(iconPattern);
  const href = match?.[1] ?? match?.[2];

  if (href) {
    try {
      return new URL(href, baseUrl).toString();
    } catch {
      // フォールバックへ進む
    }
  }

  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(baseUrl.hostname)}&sz=32`;
}

/**
 * 相対パスを含む画像 URL を安全な HTTP(S) 絶対 URL へ解決する。
 *
 * @param rawImageUrl 抽出された画像 URL 候補
 * @param baseUrl 基準 URL
 * @returns 安全な絶対 URL または `undefined`
 */
function resolveImageUrl(rawImageUrl: string | undefined, baseUrl: URL): string | undefined {
  if (!rawImageUrl) {
    return undefined;
  }
  try {
    const resolved = new URL(rawImageUrl, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * 外部 URL から OGP メタデータ（タイトル・説明・画像・サイト名・ファビコン）を取得する。
 * ネットワーク失敗やタイムアウト時はドメイン情報ベースの安全なフォールバックを返す。
 *
 * @param rawUrl 取得対象の URL 文字列
 * @returns 取得した `OgpData`、不正な URL の場合は `null`
 */
export async function fetchOgpData(rawUrl: string): Promise<OgpData | null> {
  const parsedUrl = parseSafePublicUrl(rawUrl);
  if (!parsedUrl) {
    return null;
  }

  const fallback: OgpData = {
    url: parsedUrl.toString(),
    title: parsedUrl.hostname,
    siteName: parsedUrl.hostname,
    favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedUrl.hostname)}&sz=32`,
  };

  try {
    const response = await fetch(parsedUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(4500),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; hcbnet-cms-ogp/1.0)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
    });

    if (!response.ok) {
      return fallback;
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('text/html')) {
      return fallback;
    }

    const finalUrl = parseSafePublicUrl(response.url) ?? parsedUrl;
    const html = (await response.text()).slice(0, 200_000);

    const title =
      extractMetaContent(html, 'og:title') ??
      extractMetaContent(html, 'twitter:title') ??
      extractTitle(html) ??
      finalUrl.hostname;
    const description =
      extractMetaContent(html, 'og:description') ??
      extractMetaContent(html, 'twitter:description') ??
      extractMetaContent(html, 'description');
    const image = resolveImageUrl(
      extractMetaContent(html, 'og:image') ?? extractMetaContent(html, 'twitter:image'),
      finalUrl,
    );
    const siteName = extractMetaContent(html, 'og:site_name') ?? finalUrl.hostname;
    const favicon = extractFavicon(html, finalUrl);

    return {
      url: finalUrl.toString(),
      title,
      description,
      image,
      siteName,
      favicon,
    };
  } catch {
    return fallback;
  }
}
