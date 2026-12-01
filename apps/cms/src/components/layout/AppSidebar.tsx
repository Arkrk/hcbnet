'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { LogoutButton } from '@/components/auth/LogoutButton';
import { ThemeSwitcher } from '@/components/layout/ThemeSwitcher';
import { renderNavIcon } from './CommandMenu';
import { DeployButton } from './DeployButton';
import { CMS_NAV_ITEMS, isNavItemActive } from './navigation';

export interface AppSidebarProps {
  username: string;
  onOpenCommand: () => void;
  onNavigate?: () => void;
}

const GROUPS: Array<'メイン' | 'コンテンツ' | 'ギャラリー・設定'> = [
  'メイン',
  'コンテンツ',
  'ギャラリー・設定',
];

/**
 * CMS 管理画面の左サイドバー（デスクトップ固定表示およびモバイル Drawer 内部で共用）。
 * Arc UI のセマンティックトークンを用いて現在地のみに `--accent` を適用する。
 *
 * @param props ユーザー名・コマンドパレット起動コールバック・遷移時コールバック
 * @returns サイドバーコンテンツ JSX 要素
 */
export function AppSidebar({
  username,
  onOpenCommand,
  onNavigate,
}: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col justify-between gap-6 p-4">
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-2 px-2">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex flex-col text-(--foreground) no-underline"
          >
            <span
              className="font-medium tracking-tight"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'var(--text-lg)',
              }}
            >
              hcbnet CMS
            </span>
            <span
              className="text-(--text-muted)"
              style={{ fontSize: 'var(--text-xs)' }}
            >
              @{username}
            </span>
          </Link>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onOpenCommand}
          className="w-full justify-between"
        >
          <span className="inline-flex w-full items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-(--text-secondary)">
              <Search size={15} aria-hidden="true" />
              <span>クイック移動</span>
            </span>
            <kbd
              className="rounded-md border border-(--border) bg-(--surface) px-1.5 py-0.5 text-(--text-muted)"
              style={{ fontSize: 'var(--text-xs)' }}
            >
              ⌘K
            </kbd>
          </span>
        </Button>

        <nav aria-label="メインナビゲーション" className="flex flex-col gap-5">
          {GROUPS.map((groupName) => {
            const groupItems = CMS_NAV_ITEMS.filter((item) => item.group === groupName);
            return (
              <div key={groupName} className="flex flex-col gap-1">
                <p
                  className="px-2.5 pb-1 text-(--text-muted)"
                  style={{ fontSize: 'var(--text-xs)', fontWeight: 400 }}
                >
                  {groupName}
                </p>
                {groupItems.map((item) => {
                  const active = isNavItemActive(pathname, item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className="flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 no-underline transition-colors"
                      style={{
                        fontSize: 'var(--text-sm)',
                        fontWeight: active ? 500 : 400,
                        backgroundColor: active ? 'var(--accent-subtle)' : 'transparent',
                        color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      <span className="shrink-0">{renderNavIcon(item.icon)}</span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-3 border-t border-(--border-subtle) pt-4">
        <DeployButton variant="secondary" size="sm" fullWidth />
        <div className="flex items-center justify-between gap-2">
          <ThemeSwitcher />
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
