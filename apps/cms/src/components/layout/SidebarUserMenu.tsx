'use client';

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTheme } from 'next-themes';
import { Rocket } from 'reicon-react';
import { useToastStack } from '@/components/arc/toast-stack/toast-stack';
import {
  UserMenu,
  type ThemePreference,
  type UserMenuItem,
} from '@/components/arc/user-menu/user-menu';

export interface SidebarUserMenuProps {
  username: string;
  email?: string;
  avatarUrl?: string;
  collapsed?: boolean;
}

/**
 * `useSyncExternalStore` 用の空購読関数。クライアントハイドレーション済み判定に用いる。
 *
 * @returns 購読解除関数
 */
const emptySubscribe = () => () => {};

/**
 * `next-themes` のテーマ文字列を Arc UI `UserMenu` の `ThemePreference` へ正規化する。
 *
 * @param value 現在のテーマ文字列
 * @returns `'light' | 'dark' | 'system'` のいずれか
 */
function normalizeThemePreference(value: string | undefined): ThemePreference {
  if (value === 'light' || value === 'dark' || value === 'system') {
    return value;
  }
  return 'system';
}

/**
 * サイドバー左下に配置するアカウントメニュー。
 * Arc UI の `UserMenu` コンポーネントをそのまま使用し、サイト再ビルド（`/api/deploy`）、
 * テーマ切替（`next-themes`）、およびログアウト（`POST /auth/logout`）を提供する。
 *
 * @param props ユーザー名・メールアドレス・アバター URL・サイドバー最小化状態
 * @returns Arc UI `UserMenu` およびログアウト送信用フォーム JSX 要素
 */
export function SidebarUserMenu({
  username,
  email,
  avatarUrl,
  collapsed = false,
}: SidebarUserMenuProps) {
  const { theme, setTheme } = useTheme();
  const { toast } = useToastStack();
  const logoutFormRef = useRef<HTMLFormElement>(null);
  const [deploying, setDeploying] = useState(false);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const currentTheme: ThemePreference = mounted
    ? normalizeThemePreference(theme)
    : 'system';

  /**
   * 公開サイト再ビルド用の `/api/deploy` を実行し、結果をトーストで通知する。
   */
  const handleDeploy = useCallback(async () => {
    if (deploying) {
      return;
    }
    setDeploying(true);

    try {
      const response = await fetch('/api/deploy', { method: 'POST' });
      const data = (await response.json().catch(() => null)) as
        | { triggered?: boolean; error?: string }
        | null;

      if (!response.ok || !data?.triggered) {
        const message = data?.error ?? 'サイトの再ビルド要求に失敗しました。';
        toast({
          type: 'error',
          title: 'デプロイ開始に失敗しました',
          description: message,
        });
        return;
      }

      toast({
        type: 'success',
        title: 'サイト再ビルドを開始しました',
        description: '公開サイトの反映には数分かかる場合があります。',
      });
    } catch {
      toast({
        type: 'error',
        title: '通信エラーが発生しました',
        description: 'Deploy Hook API への接続を確認してください。',
      });
    } finally {
      setDeploying(false);
    }
  }, [deploying, toast]);

  /**
   * `/auth/logout` へ POST 送信して管理画面からサインアウトする。
   * 画面遷移完了までスピナー状態を維持するため未解決の Promise を返す。
   *
   * @returns 遷移完了まで待機する Promise
   */
  const handleSignOut = useCallback(() => {
    logoutFormRef.current?.requestSubmit();
    return new Promise<void>(() => {});
  }, []);

  const menuItems = useMemo<UserMenuItem[]>(
    () => [
      {
        label: deploying ? '再ビルドを開始中...' : 'サイト再ビルド',
        icon: <Rocket size={16} aria-hidden="true" />,
        onSelect: () => {
          void handleDeploy();
        },
      },
    ],
    [deploying, handleDeploy],
  );

  return (
    <>
      <UserMenu
        user={{
          name: username,
          email: email || 'CMS 管理者',
          avatarSrc: avatarUrl,
        }}
        showName={!collapsed}
        align="start"
        showTheme
        theme={currentTheme}
        onThemeChange={(nextTheme) => setTheme(nextTheme)}
        items={menuItems}
        onSignOut={handleSignOut}
      />

      {/* POST /auth/logout 送信用フォーム */}
      <form
        ref={logoutFormRef}
        action="/auth/logout"
        method="post"
        className="hidden"
        aria-hidden="true"
      />
    </>
  );
}
