'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { Menu, Search } from 'reicon-react';
import { Button } from '@/components/arc/button/button';
import { Drawer, DrawerContent, DrawerTrigger } from '@/components/arc/drawer/drawer';
import { AppSidebar } from './AppSidebar';
import { CommandMenu } from './CommandMenu';

export interface CmsShellProps {
  username: string;
  children: ReactNode;
}

/**
 * 認証済み CMS 全ページを包むレスポンシブ管理シェル。
 * デスクトップでは左固定サイドバー、モバイルでは Arc `Drawer` ナビゲーションを表示する。
 *
 * @param props ログインユーザー名とページ本文
 * @returns CMS シェル JSX 要素
 */
export function CmsShell({ username, children }: CmsShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  return (
    <div className="min-h-screen bg-(--background) text-(--foreground)">
      {/* モバイル用トップバー */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-(--border) bg-(--surface) px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <Drawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <DrawerTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="メニューを開く"
              >
                <Menu size={18} aria-hidden="true" />
              </Button>
            </DrawerTrigger>
            <DrawerContent
              side="left"
              title="hcbnet CMS"
              description="管理画面メニュー"
            >
              <AppSidebar
                username={username}
                onOpenCommand={() => {
                  setMobileMenuOpen(false);
                  setCommandOpen(true);
                }}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </DrawerContent>
          </Drawer>
          <Link
            href="/"
            className="text-(--foreground) no-underline"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'var(--text-base)',
              fontWeight: 500,
            }}
          >
            hcbnet CMS
          </Link>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="クイック移動を開く"
          onClick={() => setCommandOpen(true)}
        >
          <Search size={16} aria-hidden="true" />
        </Button>
      </div>

      <div className="mx-auto flex min-h-screen w-full max-w-[1440px]">
        {/* デスクトップ固定サイドバー */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-(--border) bg-(--surface) lg:block">
          <AppSidebar
            username={username}
            onOpenCommand={() => setCommandOpen(true)}
          />
        </aside>

        {/* 単一のメインページコンテナ */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6">
            {children}
          </div>
        </main>
      </div>

      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
