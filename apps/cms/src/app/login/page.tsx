import { ShieldLock } from 'reicon-react';
import { Alert } from '@/components/arc/alert/alert';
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

      <section className="w-full max-w-md space-y-6 rounded-[var(--radius-surface)] border border-(--border) bg-(--surface) p-8">
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center justify-center gap-2 text-(--foreground)">
            <ShieldLock size={20} aria-hidden="true" />
            <h1
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'var(--text-2xl)',
                fontWeight: 500,
                letterSpacing: 'var(--tracking-display)',
              }}
            >
              hcbnet CMS
            </h1>
          </div>
          <p
            className="text-(--text-secondary)"
            style={{ fontSize: 'var(--text-sm)' }}
          >
            許可された GitHub アカウントでのみログインできます
          </p>
        </div>

        {errorMessage ? (
          <Alert tone="danger" title="ログインできませんでした">
            {errorMessage}
          </Alert>
        ) : null}

        {!isConfigured ? (
          <Alert tone="warning" title="環境変数の設定が必要です">
            <code>apps/cms/.env.local</code> に{' '}
            {!hasSupabase
              ? 'NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
              : 'CMS_ADMIN_GITHUB_ID（または CMS_ADMIN_EMAIL）'}{' '}
            を設定して開発サーバーを再起動してください。
          </Alert>
        ) : null}

        <GitHubLoginButton nextPath={nextPath} disabled={!isConfigured} />
      </section>
    </main>
  );
}
