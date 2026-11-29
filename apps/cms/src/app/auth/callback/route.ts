import { NextResponse } from 'next/server';
import { isAllowedAdminUser, sanitizeRedirectPath } from '@/lib/auth/admin';
import { hasSupabasePublicConfig } from '@/lib/supabase/client';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * プロキシ配下（Vercel 等）またはローカル開発環境に応じて、安全なリダイレクト先オリジンを解決する。
 *
 * @param request 受信した Request オブジェクト
 * @returns リダイレクト先のオリジン文字列
 */
function resolveOrigin(request: Request): string {
  const { origin } = new URL(request.url);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') ?? 'https';

  if (process.env.NODE_ENV !== 'development' && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }

  return origin;
}

/**
 * GitHub OAuth 認可後のコールバックハンドラ。
 * 認可コードをセッションへ交換し、許可された単一管理者かを検証してから管理画面へ遷移する。
 *
 * @param request コールバック URL クエリを含む Request
 * @returns ログイン結果に応じたリダイレクトレスポンス
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = resolveOrigin(request);

  if (!hasSupabasePublicConfig()) {
    return NextResponse.redirect(`${origin}/login`);
  }

  const oauthError = requestUrl.searchParams.get('error');
  if (oauthError) {
    return NextResponse.redirect(`${origin}/login?error=oauth_denied`);
  }

  const code = requestUrl.searchParams.get('code');
  const nextPath = sanitizeRedirectPath(requestUrl.searchParams.get('next'));

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  if (!isAllowedAdminUser(data.user)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=unauthorized`);
  }

  return NextResponse.redirect(`${origin}${nextPath}`);
}
