import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@hcbnet/types';

let cachedClient: SupabaseClient<Database> | null = null;

/**
 * Astro 公開サイト（ビルド時データ取得・クライアント側 RPC）向けの
 * Supabase クライアントを取得する。
 * 環境変数が未設定の初期セットアップ段階では `null` を返し、静的ビルドを妨げない。
 *
 * @returns Database 型付き Supabase クライアント、または未設定時は `null`
 */
export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (cachedClient) {
    return cachedClient;
  }

  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const publishableKey = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    return null;
  }

  cachedClient = createClient<Database>(url, publishableKey);
  return cachedClient;
}

/**
 * Supabase クライアントを必須として取得し、環境変数未設定時はエラーを送出する。
 *
 * @returns Database 型付き Supabase クライアント
 */
export function requireSupabaseClient(): SupabaseClient<Database> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase の環境変数（PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_PUBLISHABLE_KEY）が設定されていません。',
    );
  }
  return client;
}

/**
 * 記事のいいね数を Supabase RPC（`toggle_post_like`）経由でアトミックに増減する。
 *
 * @param postId 対象記事の UUID
 * @param increment 増加する場合は `true`（+1）、取り消す場合は `false`（-1）
 * @returns 更新後のいいね数
 */
export async function togglePostLike(
  postId: string,
  increment: boolean,
): Promise<number> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase.rpc('toggle_post_like', {
    target_post_id: postId,
    delta: increment ? 1 : -1,
  });

  if (error) {
    throw new Error(`いいね数の更新に失敗しました: ${error.message}`);
  }

  return data;
}
