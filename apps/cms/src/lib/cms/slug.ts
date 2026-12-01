/**
 * 入力文字列を URL 安全なスラッグ（小文字英数字とハイフン）へ正規化する。
 *
 * @param input スラッグ候補の文字列（タイトルや手入力値）
 * @returns 正規化済みのスラッグ文字列
 */
export function normalizeSlug(input: string): string {
  return input
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * タイトルから初期スラッグを生成する。
 * 英数字が含まれない日本語のみのタイトルでは日付ベースのフォールバックスラッグを返す。
 *
 * @param title 記事またはカテゴリのタイトル
 * @param prefix フォールバック時に付与する接頭辞
 * @returns URL として使用可能なスラッグ文字列
 */
export function generateSlugFromTitle(title: string, prefix = 'post'): string {
  const normalized = normalizeSlug(title);
  if (normalized) {
    return normalized;
  }
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');
  return `${prefix}-${stamp}`;
}

/**
 * YouTube の URL または動画 ID 文字列から 11 文字の動画 ID を抽出する。
 *
 * @param input YouTube URL（watch / youtu.be / shorts / embed）または動画 ID
 * @returns 抽出された動画 ID、抽出できない場合は `null`
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = url.pathname.replace(/^\/+/, '').split('/')[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
        return v;
      }
      const segments = url.pathname.split('/').filter(Boolean);
      const embedIndex = segments.findIndex((s) =>
        ['embed', 'shorts', 'live'].includes(s),
      );
      if (embedIndex >= 0 && segments[embedIndex + 1]) {
        const id = segments[embedIndex + 1];
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}
