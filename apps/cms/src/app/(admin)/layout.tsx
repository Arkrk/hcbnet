import type { ReactNode } from 'react';
import { CmsShell } from '@/components/layout/CmsShell';
import { getGitHubUsername, requireAdminUser } from '@/lib/auth/admin';

export const dynamic = 'force-dynamic';

/**
 * 認証済み管理画面すべての共通レイアウト。
 * `requireAdminUser()` で管理者セッションを検証し、`CmsShell` でラップする。
 *
 * @param props 子ページ要素を含むプロパティ
 * @returns 管理画面シェル付きの JSX 要素
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdminUser();
  const username = getGitHubUsername(user) ?? user.email ?? 'admin';
  const email = user.email ?? '';
  const avatarUrl =
    typeof user.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : undefined;

  return (
    <CmsShell username={username} email={email} avatarUrl={avatarUrl}>
      {children}
    </CmsShell>
  );
}
