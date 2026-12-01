import { NextResponse, type NextRequest } from 'next/server';
import { getAuthenticatedAdminUser } from '@/lib/auth/admin';
import { fetchOgpData } from '@/lib/cms/ogp';

/**
 * クエリパラメータで指定された URL の OGP メタデータを取得する GET ハンドラ。
 *
 * @param request `?url=...` を含むリクエスト
 * @returns 取得した OGP メタデータの JSON レスポンス
 */
export async function GET(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  const targetUrl = request.nextUrl.searchParams.get('url') ?? '';
  const ogp = await fetchOgpData(targetUrl);
  if (!ogp) {
    return NextResponse.json(
      { error: '有効な HTTP / HTTPS URL を指定してください。' },
      { status: 400 },
    );
  }

  return NextResponse.json(ogp);
}

/**
 * リクエストボディ `{ url: string }` から OGP メタデータを取得する POST ハンドラ。
 *
 * @param request JSON ボディ `{ url: string }` を含むリクエスト
 * @returns 取得した OGP メタデータの JSON レスポンス
 */
export async function POST(request: NextRequest) {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const targetUrl = body && typeof body.url === 'string' ? body.url : '';
  const ogp = await fetchOgpData(targetUrl);

  if (!ogp) {
    return NextResponse.json(
      { error: '有効な HTTP / HTTPS URL を指定してください。' },
      { status: 400 },
    );
  }

  return NextResponse.json(ogp);
}
