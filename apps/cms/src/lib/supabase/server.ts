import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@hcbnet/types';
import { getSupabasePublicConfig } from './client';

/**
 * Next.js Server Components / Route Handlers / Server Actions 用の
 * Supabase サーバークライアントを生成する。
 * Cookie 経由で認証済み管理者セッションを引き継ぐ。
 *
 * @returns Database 型付き Supabase サーバークライアントの Promise
 */
export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Component 描画中の Cookie 書き込み不可コンテキストは無視する
        }
      },
    },
  });
}
