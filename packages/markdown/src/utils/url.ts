const SAFE_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * 文字列を検証し、`http:` または `https:` スキームを持つ安全な `URL` オブジェクトへ変換する。
 * 不正なURL文字列や `javascript:` / `data:` などの危険なスキームの場合は `null` を返す。
 *
 * @param raw 検証対象のURL文字列
 * @returns 安全と判定された `URL` オブジェクト、無効な場合は `null`
 */
export function parseSafeHttpUrl(raw: string): URL | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const url = new URL(trimmed);
    if (!SAFE_PROTOCOLS.has(url.protocol)) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

/**
 * 文字列が有効かつ安全な HTTP / HTTPS URL かどうかを判定する。
 *
 * @param raw 検証対象のURL文字列
 * @returns 安全な HTTP / HTTPS URL であれば `true`
 */
export function isSafeHttpUrl(raw: string): boolean {
  return parseSafeHttpUrl(raw) !== null;
}

/**
 * 画像の `src` 属性として安全に利用できる URL 文字列かを検証・正規化する。
 * `http:` / `https:` スキームの絶対 URL、または `/` 始まり（プロトコル相対 `//` 除く）のサイト内パスを許可する。
 *
 * @param raw 検証対象の画像 URL 文字列
 * @returns 安全と判定された正規化済み URL 文字列、無効な場合は `null`
 */
export function parseSafeImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  const parsed = parseSafeHttpUrl(trimmed);
  return parsed ? parsed.href : null;
}

/**
 * 安全な HTTP / HTTPS URL 文字列からホスト名（ドメイン部分）を抽出する。
 *
 * @param raw 対象のURL文字列
 * @returns ホスト名、無効なURLの場合は `null`
 */
export function extractHostname(raw: string): string | null {
  const url = parseSafeHttpUrl(raw);
  if (!url) return null;
  return url.hostname;
}

/**
 * 指定されたURLのドメインに対応する Google Favicon サービスURLを生成する。
 *
 * @param raw リンク先のURL文字列
 * @returns ファビコン画像URL、無効なURLの場合は `null`
 */
export function getFaviconUrl(raw: string): string | null {
  const hostname = extractHostname(raw);
  if (!hostname) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=32`;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * YouTubeの動画ID単体または各種YouTube URL（watch / youtu.be / embed / shorts）から
 * 11文字の動画IDを安全に抽出・検証する。
 *
 * @param input YouTube動画IDまたはYouTube URL文字列
 * @returns 検証済みの11文字動画ID、不正な入力の場合は `null`
 */
export function extractYoutubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  const parsed = parseSafeHttpUrl(trimmed);
  if (!parsed) return null;

  const host = parsed.hostname.replace(/^www\./, '');
  let candidate: string | null = null;

  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
      candidate = parsed.pathname.split('/')[2] ?? null;
    }
  }

  if (candidate && YOUTUBE_ID_REGEX.test(candidate)) {
    return candidate;
  }

  return null;
}
