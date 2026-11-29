import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@hcbnet/types';

/**
 * ブラウザ側・共通レイヤーで使用する Supabase 公開設定が環境変数に揃っているかを判定する。
 *
 * @returns `NEXT_PUBLIC_SUPABASE_URL` と `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` が設定されていれば `true`
 */
export function hasSupabasePublicConfig(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

/**
 * ブラウザ側で使用する Supabase 公開設定（URL・Publishable Key）を取得し、未設定時は例外を送出する。
 *
 * @returns Supabase URL と Publishable Key の設定オブジェクト
 */
export function getSupabasePublicConfig(): { url: string; publishableKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      'Supabase の環境変数（NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY）が設定されていません。',
    );
  }

  return { url, publishableKey };
}

/**
 * クライアントコンポーネント用の Supabase ブラウザクライアントを生成する。
 *
 * @returns Database 型付き Supabase ブラウザクライアント
 */
export function createSupabaseBrowserClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  return createBrowserClient<Database>(url, publishableKey);
}
