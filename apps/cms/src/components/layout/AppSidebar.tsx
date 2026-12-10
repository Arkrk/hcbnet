'use client';

import type { RefObject } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, SidebarLeft, Xmark } from 'reicon-react';
import { Tooltip } from '@/components/arc/tooltip/tooltip';
import { renderNavIcon } from './CommandMenu';
import { CMS_NAV_ITEMS, isNavItemActive } from './navigation';
import { SidebarUserMenu } from './SidebarUserMenu';
import styles from './CmsShell.module.css';

export interface AppSidebarProps {
  username: string;
  email?: string;
  avatarUrl?: string;
  collapsed?: boolean;
  mode: 'desktop' | 'mobile';
  onToggleCollapse?: () => void;
  onCloseMobile?: () => void;
  closeButtonRef?: RefObject<HTMLButtonElement | null>;
  onOpenCommand: () => void;
  onNavigate?: () => void;
}

const PRIMARY_ITEMS = CMS_NAV_ITEMS.filter(
  (item) => item.group === 'メイン' || item.group === 'コンテンツ',
);
const SECONDARY_ITEMS = CMS_NAV_ITEMS.filter(
  (item) => item.group === 'ギャラリー・設定',
);

/**
 * サイドバー先頭に表示する幾何学ブランドマーク SVG を描画する。
 *
 * @returns 18px のモノクロームブランドマーク要素
 */
function BrandMark() {
  return (
    <span className={styles.brandMark} aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path
          d="M9 1.75A7.25 7.25 0 1 0 16.25 9H9V1.75Z"
          fill="currentColor"
        />
        <path
          d="M10.75 1.98A7.26 7.26 0 0 1 16.02 7.25H10.75V1.98Z"
          fill="currentColor"
          fillOpacity="0.45"
        />
      </svg>
    </span>
  );
}

/**
 * CMS 管理画面の共通サイドバー（デスクトップ展開／最小化およびモバイルスライドシートで共用）。
 * 上部のブランド・開閉ボタン、クイック検索バー、主要／補助ナビゲーション、
 * および左下のアカウントドロップダウンメニューを構成する。
 *
 * @param props ユーザー情報・表示モード・開閉およびコマンド起動コールバック
 * @returns サイドバー内部 JSX 要素
 */
export function AppSidebar({
  username,
  email,
  avatarUrl,
  collapsed = false,
  mode,
  onToggleCollapse,
  onCloseMobile,
  closeButtonRef,
  onOpenCommand,
  onNavigate,
}: AppSidebarProps) {
  const pathname = usePathname();
  const isCollapsed = mode === 'desktop' && collapsed;

  const collapseButton = (
    <button
      type="button"
      className={styles.iconButton}
      onClick={onToggleCollapse}
      aria-label={isCollapsed ? 'サイドバーを展開' : 'サイドバーを最小化'}
      aria-expanded={!isCollapsed}
    >
      <SidebarLeft size={17} aria-hidden="true" />
    </button>
  );

  const searchButton = (
    <button
      type="button"
      className={styles.searchTrigger}
      data-collapsed={isCollapsed ? 'true' : 'false'}
      onClick={onOpenCommand}
      aria-label="クイック移動を開く"
    >
      {isCollapsed ? (
        <Search size={16} aria-hidden="true" />
      ) : (
        <>
          <span className={styles.searchTriggerLead}>
            <Search size={15} aria-hidden="true" />
            <span>検索</span>
          </span>
          <kbd className={styles.searchShortcut}>⌘K</kbd>
        </>
      )}
    </button>
  );

  /**
   * 個別のナビゲーションリンクを描画し、最小化時は右側にツールチップを付与する。
   *
   * @param item ナビゲーション項目定義
   * @returns リンク要素（最小化時は Tooltip でラップ）
   */
  function renderNavItem(item: (typeof CMS_NAV_ITEMS)[number]) {
    const active = isNavItemActive(pathname, item.href);
    const link = (
      <Link
        key={item.id}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        aria-label={isCollapsed ? item.label : undefined}
        data-collapsed={isCollapsed ? 'true' : 'false'}
        className={styles.navItem}
      >
        <span className={styles.navIcon}>{renderNavIcon(item.icon)}</span>
        {!isCollapsed ? (
          <span className={styles.navLabel}>{item.label}</span>
        ) : null}
      </Link>
    );

    if (isCollapsed) {
      return (
        <Tooltip key={item.id} content={item.label} side="right">
          {link}
        </Tooltip>
      );
    }

    return link;
  }

  return (
    <div
      className={styles.sidebarInner}
      data-collapsed={isCollapsed ? 'true' : 'false'}
    >
      {/* ブランド・開閉コントロール行 */}
      <div className={styles.brandRow}>
        {!isCollapsed ? (
          <Link href="/" onClick={onNavigate} className={styles.brandLink}>
            <BrandMark />
            <span className={styles.brandName}>hcbnet CMS</span>
          </Link>
        ) : null}

        {mode === 'desktop' ? (
          isCollapsed ? (
            <Tooltip content="サイドバーを展開" side="right">
              {collapseButton}
            </Tooltip>
          ) : (
            collapseButton
          )
        ) : (
          <button
            ref={closeButtonRef}
            type="button"
            className={styles.iconButton}
            onClick={onCloseMobile}
            aria-label="メニューを閉じる"
          >
            <Xmark size={17} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 検索トリガー（⌘K） */}
      {isCollapsed ? (
        <Tooltip content="クイック移動 (⌘K)" side="right">
          {searchButton}
        </Tooltip>
      ) : (
        searchButton
      )}

      {/* メイン・ギャラリー／設定ナビゲーション */}
      <nav aria-label="メインナビゲーション" className={styles.nav}>
        <div className={styles.navGroup}>
          {PRIMARY_ITEMS.map((item) => renderNavItem(item))}
        </div>

        <div className={styles.navGroup}>
          {isCollapsed ? (
            <div className={styles.navGroupDivider} aria-hidden="true" />
          ) : (
            <div className={styles.navGroupHeader}>ギャラリー・設定</div>
          )}
          {SECONDARY_ITEMS.map((item) => renderNavItem(item))}
        </div>
      </nav>

      {/* 左下ユーザーメニュー（サイト再ビルド・テーマ切替・ログアウト） */}
      <div className={styles.sidebarFooter}>
        <SidebarUserMenu
          username={username}
          email={email}
          avatarUrl={avatarUrl}
          collapsed={isCollapsed}
        />
      </div>
    </div>
  );
}
