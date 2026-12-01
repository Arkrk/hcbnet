import { NextResponse } from 'next/server';
import { getAuthenticatedAdminUser } from '@/lib/auth/admin';

/**
 * 公開用 Astro 静的サイトの Deploy Hook を実行し再ビルドをトリガーする POST ハンドラ。
 * 環境変数 `WEBSITE_DEPLOY_HOOK_URL` が未設定の場合は設定案内エラーを返す。
 *
 * @returns デプロイトリガー実行結果の JSON レスポンス
 */
export async function POST() {
  const user = await getAuthenticatedAdminUser();
  if (!user) {
    return NextResponse.json({ error: '認証が必要です。' }, { status: 401 });
  }

  const hookUrl = process.env.WEBSITE_DEPLOY_HOOK_URL?.trim();
  if (!hookUrl) {
    return NextResponse.json(
      {
        error:
          '環境変数 WEBSITE_DEPLOY_HOOK_URL が設定されていません。ホスティングの Deploy Hook URL を設定してください。',
      },
      { status: 400 },
    );
  }

  try {
    const parsed = new URL(hookUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return NextResponse.json(
        { error: 'WEBSITE_DEPLOY_HOOK_URL の形式が不正です。' },
        { status: 400 },
      );
    }

    const response = await fetch(parsed.toString(), {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      return NextResponse.json(
        {
          error: `Deploy Hook の呼び出しに失敗しました（ステータス: ${response.status}）。`,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      triggered: true,
      triggeredAt: new Date().toISOString(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Deploy Hook の送信中にエラーが発生しました。';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
