import { renderMarkdown } from '@hcbnet/markdown';
import { Home } from 'reicon-react';
import { LogoutButton } from '@/components/auth/LogoutButton';
import { ThemeSwitcher } from '@/components/layout/ThemeSwitcher';
import { getGitHubUsername, requireAdminUser } from '@/lib/auth/admin';

export const dynamic = 'force-dynamic';

/**
 * CMSのトップダッシュボードページ（サーバーコンポーネント）。
 * GitHub OAuth 認証済み管理者のみ閲覧可能とし、ログイン中アカウント表示とログアウト機能を提供する。
 *
 * @returns ダッシュボード画面のJSX要素
 */
export default async function DashboardPage() {
  const user = await requireAdminUser();
  const displayName = getGitHubUsername(user) ?? user.email ?? 'Admin';

  const { html } = await renderMarkdown(`
## CMS 認証・基盤セットアップ完了

\`@hcbnet/markdown\`、**Arc UI**、**next-themes**、**Reicon**、および **GitHub OAuth 単一管理者ガード** で保護された CMS ダッシュボードです。

:::important[Phase 2 確認]
Supabase RLS（\`admin_users\` + \`is_admin()\`）と CMS 側 \`proxy.ts\` / \`requireAdminUser()\` の多層防御が有効です。
:::
`);

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-(--border) pb-5">
        <div className="flex items-center gap-2.5">
          <Home size={20} />
          <h1 className="text-xl font-semibold tracking-tight">hcbnet CMS</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-lg border border-(--border) bg-(--surface-muted) px-2.5 py-1 text-xs font-medium text-(--text-secondary)">
            @{displayName}
          </span>
          <ThemeSwitcher />
          <LogoutButton />
        </div>
      </header>

      <section className="rounded-2xl border border-(--border) bg-(--surface) p-6">
        <div
          className="md-content"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </section>
    </main>
  );
}
