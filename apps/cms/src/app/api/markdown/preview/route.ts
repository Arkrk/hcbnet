import { renderMarkdown } from '@hcbnet/markdown';
import type { OgpData } from '@hcbnet/types';
import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdminUser } from '@/lib/auth/admin';
import { fetchOgpData } from '@/lib/cms/ogp';

/**
 * 共通 `@hcbnet/markdown` パイプラインで Markdown をライブプレビュー用 HTML へ変換する POST ハンドラ。
 * 同一リクエスト内の重複 URL はメモ化して OGP 解決の遅延を抑える。
 *
 * @param request JSON ボディ `{ markdown: string, resolveOgp?: boolean }` を含むリクエスト
 * @returns 変換済み HTML と見出し一覧を含む JSON レスポンス
 */
export async function POST(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    markdown?: unknown;
    resolveOgp?: unknown;
  } | null;

  const markdown = body && typeof body.markdown === 'string' ? body.markdown : '';
  const shouldResolveOgp = body?.resolveOgp !== false;

  try {
    const cache = new Map<string, Promise<OgpData | null>>();
    const resolveOgp = shouldResolveOgp
      ? (url: string) => {
          const existing = cache.get(url);
          if (existing) {
            return existing;
          }
          const promise = fetchOgpData(url);
          cache.set(url, promise);
          return promise;
        }
      : undefined;

    const rendered = await renderMarkdown(markdown, { resolveOgp });
    return NextResponse.json(rendered);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Markdown のプレビュー生成に失敗しました。';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
