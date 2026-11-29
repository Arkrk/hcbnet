import { NextResponse } from 'next/server';
import { hasSupabasePublicConfig } from '@/lib/supabase/client';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * CMS 管理画面からのログアウト処理を行う Route Handler。
 * Supabase セッションを破棄し、ログイン画面へリダイレクトする。
 *
 * @param request ログアウトリクエスト
 * @returns `/login` への 303 リダイレクトレスポンス
 */
export async function POST(request: Request) {
  if (hasSupabasePublicConfig()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }

  return NextResponse.redirect(new URL('/login', request.url), {
    status: 303,
  });
}
