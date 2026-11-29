import { AlertCircle, ShieldLock } from 'reicon-react';
import { GitHubLoginButton } from '@/components/auth/GitHubLoginButton';
import { ThemeSwitcher } from '@/components/layout/ThemeSwitcher';
import {
  hasAdminAllowlistConfig,
  sanitizeRedirectPath,
} from '@/lib/auth/admin';
import { hasSupabasePublicConfig } from '@/lib/supabase/client';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{
    error?: string;
    next?: string;
  }>;
}

/**
 * ログイン画面のクエリパラメータに応じたエラーメッセージを返す。
 *
 * @param errorCode URL クエリ `error` の識別子
 * @returns ユーザー向け日本語エラーメッセージ、該当なしの場合は `null`
 */
function resolveErrorMessage(errorCode: string | undefined): string | null {
  switch (errorCode) {
    case 'unauthorized':
      return 'この GitHub アカウントには CMS 管理権限がありません。許可された管理者アカウントでログインしてください。';
    case 'oauth_denied':
      return 'GitHub での認証がキャンセルされました。';
    case 'auth_failed':
      return 'ログイン処理に失敗しました。Supabase の GitHub OAuth 設定とコールバック URL を確認してください。';
    default:
      return null;
  }
}

/**
 * CMS 管理画面専用の GitHub OAuth ログインページ（サーバーコンポーネント）。
 * Email ログインは提供せず、許可された単一管理者の GitHub ログインのみを受け付ける。
 *
 * @param props 遷移先やエラーコードを含む searchParams
 * @returns ログイン画面の JSX 要素
 */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeRedirectPath(params.next);
  const errorMessage = resolveErrorMessage(params.error);

  const hasSupabase = hasSupabasePublicConfig();
  const hasAllowlist = hasAdminAllowlistConfig();
  const isConfigured = hasSupabase && hasAllowlist;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div className="absolute top-6 right-6">
        <ThemeSwitcher />
      </div>

      <section className="w-full max-w-md space-y-6 rounded-3xl border border-(--border) bg-(--surface) p-8 shadow-(--shadow-raised)">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-(--border) bg-(--surface-muted) text-(--foreground)">
            <ShieldLock size={22} />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">hcbnet CMS</h1>
            <p className="text-sm text-(--text-secondary)">
              許可された GitHub アカウントでのみログインできます
            </p>
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-(--danger)/30 bg-(--danger)/10 p-4 text-sm text-(--danger)"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {!isConfigured ? (
          <div className="space-y-1.5 rounded-2xl border border-(--warning)/35 bg-(--warning)/10 p-4 text-xs leading-relaxed text-(--warning)">
            <p className="font-semibold">環境変数の設定が必要です</p>
            <p>
              <code>apps/cms/.env.local</code> に{' '}
              {!hasSupabase
                ? 'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
                : 'CMS_ADMIN_GITHUB_ID（または CMS_ADMIN_EMAIL）'}{' '}
              を設定して開発サーバーを再起動してください。
            </p>
          </div>
        ) : null}

        <GitHubLoginButton nextPath={nextPath} disabled={!isConfigured} />
      </section>
    </main>
  );
}
