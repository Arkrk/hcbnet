import { createServerClient } from '@supabase/ssr';
import type { Database } from '@hcbnet/types';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedAdminUser } from '@/lib/auth/admin';
import { hasSupabasePublicConfig } from '@/lib/supabase/client';

/**
 * 認証不要な公開パス（ログイン画面および OAuth コールバック・ログアウト用ルート）かを判定する。
 *
 * @param pathname リクエストのパス名
 * @returns 認証前でも通過させるパスであれば `true`
 */
function isAuthRoute(pathname: string): boolean {
  return pathname === '/login' || pathname.startsWith('/auth/');
}

/**
 * API ルートかどうかを判定する。
 * API ルートは未認証時に HTML リダイレクトではなく JSON 401 を返す。
 *
 * @param pathname リクエストのパス名
 * @returns `/api/` 配下であれば `true`
 */
function isApiRoute(pathname: string): boolean {
  return pathname.startsWith('/api/');
}

/**
 * Supabase Cookie を維持したままリダイレクトレスポンスを構築する。
 *
 * @param target リダイレクト先 URL
 * @param sourceResponse Supabase SSR が設定・削除した Cookie を含むレスポンス
 * @returns Cookie が引き継がれたリダイレクト用 NextResponse
 */
function createRedirectWithCookies(
  target: URL,
  sourceResponse: NextResponse,
): NextResponse {
  const redirectResponse = NextResponse.redirect(target);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

/**
 * Supabase Cookie を維持したまま未認証エラー用 JSON レスポンスを構築する。
 *
 * @param message エラーメッセージ
 * @param status HTTP ステータスコード
 * @param sourceResponse Cookie を含む元のレスポンス
 * @returns JSON エラーレスポンス
 */
function createJsonErrorWithCookies(
  message: string,
  status: number,
  sourceResponse?: NextResponse,
): NextResponse {
  const jsonResponse = NextResponse.json({ error: message }, { status });
  if (sourceResponse) {
    for (const cookie of sourceResponse.cookies.getAll()) {
      jsonResponse.cookies.set(cookie);
    }
  }
  return jsonResponse;
}

/**
 * Next.js 16 Proxy による CMS 全体のセッション更新および GitHub OAuth 認証ガード。
 *
 * @param request 受信した NextRequest
 * @returns 認証検証後のレスポンスまたはリダイレクトレスポンス
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!hasSupabasePublicConfig()) {
    if (isAuthRoute(pathname)) {
      return NextResponse.next();
    }
    if (isApiRoute(pathname)) {
      return createJsonErrorWithCookies('認証設定が完了していません。', 503);
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({
            request,
          });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (pathname === '/login') {
    if (user && isAllowedAdminUser(user)) {
      return createRedirectWithCookies(new URL('/', request.url), response);
    }
    return response;
  }

  if (pathname.startsWith('/auth/')) {
    return response;
  }

  if (!user) {
    if (isApiRoute(pathname)) {
      return createJsonErrorWithCookies('認証が必要です。', 401, response);
    }
    const loginUrl = new URL('/login', request.url);
    const nextPath = `${pathname}${search}`;
    if (nextPath && nextPath !== '/') {
      loginUrl.searchParams.set('next', nextPath);
    }
    return createRedirectWithCookies(loginUrl, response);
  }

  if (!isAllowedAdminUser(user)) {
    await supabase.auth.signOut();
    if (isApiRoute(pathname)) {
      return createJsonErrorWithCookies('アクセス権限がありません。', 403, response);
    }
    const unauthorizedUrl = new URL('/login', request.url);
    unauthorizedUrl.searchParams.set('error', 'unauthorized');
    return createRedirectWithCookies(unauthorizedUrl, response);
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
